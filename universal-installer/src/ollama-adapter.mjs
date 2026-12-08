import { spawnSync } from "node:child_process";

export const DEFAULT_OLLAMA_ENDPOINT = "http://127.0.0.1:11434";
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;

function text(value) {
  return String(value || "").trim();
}

function resolveEndpoint(endpoint) {
  if (!endpoint) return DEFAULT_OLLAMA_ENDPOINT;
  const url = new URL(endpoint);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Ollama endpoint must use HTTP or HTTPS.");
  if (url.protocol === "http:" && !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("Refusing non-loopback Ollama HTTP endpoint.");
  }
  if (url.username || url.password) throw new Error("Ollama endpoint credentials are not supported.");
  return url.origin;
}

export function detect({ spawn = spawnSync, endpoint = DEFAULT_OLLAMA_ENDPOINT } = {}) {
  let commandFound = false;
  let executable = null;
  let version = null;
  try {
    const probe = spawn(process.platform === "win32" ? "where.exe" : "which", ["ollama"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 3000
    });
    if (probe.status === 0) {
      executable = text(probe.stdout).split(/\r?\n/)[0] || null;
      commandFound = Boolean(executable);
    }
  } catch {}

  if (commandFound) {
    try {
      const probe = spawn("ollama", ["--version"], {
        encoding: "utf8",
        windowsHide: true,
        timeout: 3000
      });
      if (probe.status === 0) {
        const output = text(probe.stdout || probe.stderr);
        const match = output.match(/(?:ollama\s+)?(?:version\s*)?([0-9]+\.[0-9]+\.[0-9]+(?:[-+._a-zA-Z0-9]*)?)/i);
        version = match?.[1] || output || null;
      }
    } catch {}
  }

  return {
    detected: commandFound,
    commandFound,
    executable,
    version,
    endpoint: resolveEndpoint(endpoint),
    integrationStatus: "NOT_VERIFIED"
  };
}

async function requestJson(fetchImpl, url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { ...options, redirect: "error", signal: controller.signal });
    const declaredLength = response.headers?.get?.("content-length");
    if (/^\d+$/.test(declaredLength || "") && Number(declaredLength) > MAX_RESPONSE_BYTES) {
      if (response.body?.cancel) {
        try { await response.body.cancel(); } catch {}
      }
      throw new Error("Ollama response exceeds the 8 MiB limit.");
    }
    let body;
    if (response.body?.getReader) {
      const reader = response.body.getReader();
      const chunks = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = Buffer.from(value);
          totalBytes += chunk.byteLength;
          if (totalBytes > MAX_RESPONSE_BYTES) {
            await reader.cancel().catch(() => {});
            throw new Error("Ollama response exceeds the 8 MiB limit.");
          }
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks, totalBytes).toString("utf8");
      } finally {
        reader.releaseLock();
      }
    } else {
      throw new Error("Ollama response body is unavailable.");
    }
    let json = null;
    try { json = body ? JSON.parse(body) : null; } catch {}
    if (!response.ok) throw new Error(`Ollama API returned HTTP ${response.status}.`);
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectRuntime(status, { fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  const endpoint = resolveEndpoint(status?.endpoint);
  try {
    const version = await requestJson(fetchImpl, `${endpoint}/api/version`, {}, timeoutMs);
    return { reachable: true, endpoint, version: version?.version || null };
  } catch (error) {
    return {
      reachable: false,
      endpoint,
      reason: error?.name === "AbortError" ? "Request timed out." : "Service or API endpoint is unavailable."
    };
  }
}

export async function listModels(status, { fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  const endpoint = resolveEndpoint(status?.endpoint);
  try {
    const result = await requestJson(fetchImpl, `${endpoint}/api/tags`, {}, timeoutMs);
    const models = Array.isArray(result?.models) ? result.models.map((model) => ({
      name: model.name,
      size: Number.isFinite(model.size) ? model.size : null,
      modifiedAt: model.modified_at || null,
      digest: model.digest || null,
      details: model.details || null
    })) : [];
    return { reachable: true, endpoint, models };
  } catch (error) {
    return {
      reachable: false,
      endpoint,
      models: [],
      reason: error?.name === "AbortError" ? "Request timed out." : "Service or API endpoint is unavailable."
    };
  }
}

export function inspectCapabilities(runtime, models) {
  return {
    textGeneration: Boolean(runtime?.reachable),
    instructionFollowing: Boolean(runtime?.reachable && models?.models?.length),
    structuredOutput: false,
    codingAssistance: false,
    contextHandling: false,
    modelCount: models?.models?.length || 0,
    caveat: "Capabilities require explicit live generation and coding-task checks."
  };
}

export async function testConnection(status, options = {}) {
  const runtime = await inspectRuntime(status, options);
  const models = runtime.reachable ? await listModels(status, options) : { reachable: false, models: [], reason: runtime.reason };
  return {
    ...runtime,
    models: models.models,
    modelCount: models.models.length,
    verified: runtime.reachable,
    status: runtime.reachable ? "API_REACHABLE" : "UNAVAILABLE"
  };
}

export async function generate(status, model, prompt, { fetchImpl = fetch, timeoutMs = 60000, numPredict = null, think = null, format = null } = {}) {
  if (!model || !text(model)) throw new Error("A model name is required.");
  if (!text(prompt)) throw new Error("A prompt is required.");
  if (numPredict !== null && (!Number.isInteger(numPredict) || numPredict < 1 || numPredict > 4096)) {
    throw new Error("numPredict must be an integer from 1 to 4096.");
  }
  if (think !== null && typeof think !== "boolean") throw new Error("think must be a boolean when specified.");
  if (format !== null && typeof format !== "string" && (typeof format !== "object" || Array.isArray(format))) {
    throw new Error("format must be a string or JSON schema object.");
  }
  const endpoint = resolveEndpoint(status?.endpoint);
  const body = { model, prompt: text(prompt), stream: false };
  if (numPredict !== null) body.options = { num_predict: numPredict };
  if (think !== null) body.think = think;
  if (format !== null) body.format = format;
  const result = await requestJson(fetchImpl, `${endpoint}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }, timeoutMs);
  if (!Object.prototype.hasOwnProperty.call(result || {}, "response")) {
    throw new Error("Ollama returned an invalid generation response.");
  }
  return {
    model,
    response: result.response,
    done: result.done === true,
    evalCount: result.eval_count || null,
    promptEvalCount: result.prompt_eval_count || null,
    totalDuration: result.total_duration || null
  };
}

export async function embed(status, model, input, { fetchImpl = fetch, timeoutMs = 60000 } = {}) {
  if (!model || !text(model)) throw new Error("An embedding model name is required.");
  const inputs = (Array.isArray(input) ? input : [input]).map(text);
  if (!inputs.length || inputs.some((item) => !item)) throw new Error("Non-empty embedding input is required.");
  const endpoint = resolveEndpoint(status?.endpoint);
  const result = await requestJson(fetchImpl, `${endpoint}/api/embed`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model, input: inputs })
  }, timeoutMs);
  if (!Array.isArray(result?.embeddings) || result.embeddings.length !== inputs.length) {
    throw new Error("Ollama returned an invalid embedding response.");
  }
  const embeddings = result.embeddings.map((vector) => {
    if (!Array.isArray(vector) || vector.length === 0 || vector.some((value) => !Number.isFinite(value))) {
      throw new Error("Ollama returned an invalid embedding vector.");
    }
    return vector;
  });
  if (embeddings.some((vector) => vector.length !== embeddings[0].length)) {
    throw new Error("Ollama returned embeddings with inconsistent dimensions.");
  }
  return { model, embeddings, promptEvalCount: result.prompt_eval_count || null, totalDuration: result.total_duration || null };
}

export async function healthCheck(options = {}) {
  const status = detect(options);
  const runtime = await inspectRuntime(status, options);
  const models = runtime.reachable ? await listModels(status, options) : { reachable: false, models: [], reason: runtime.reason };
  const capabilities = inspectCapabilities(runtime, models);
  return {
    provider: "ollama",
    ...status,
    runtime,
    models: models.models,
    capabilities
  };
}
