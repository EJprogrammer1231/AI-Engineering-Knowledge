import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_OLLAMA_ENDPOINT,
  detect,
  embed,
  generate,
  healthCheck,
  inspectCapabilities,
  listModels,
  testConnection
} from "../src/ollama-adapter.mjs";
import { runCli } from "../src/cli.mjs";

function jsonResponse(json, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(json)
  };
}

test("detect reports executable unavailable without making an API claim", () => {
  const result = detect({
    spawn: () => ({ status: 1, stdout: "", stderr: "" })
  });
  assert.equal(result.detected, false);
  assert.equal(result.commandFound, false);
  assert.equal(result.endpoint, DEFAULT_OLLAMA_ENDPOINT);
  assert.equal(result.integrationStatus, "NOT_VERIFIED");
});

test("detect parses an Ollama version from the executable", () => {
  const result = detect({
    spawn: (command) => command === "where.exe"
      ? { status: 0, stdout: "C:\\Ollama\\ollama.exe\r\n", stderr: "" }
      : { status: 0, stdout: "ollama version 0.40.21\r\n", stderr: "" }
  });
  assert.equal(result.detected, true);
  assert.equal(result.version, "0.40.21");
  assert.equal(result.executable, "C:\\Ollama\\ollama.exe");
});

test("testConnection reports service and API reachability without model loading", async () => {
  const fetchImpl = async (url) => {
    if (url.endsWith("/api/version")) return jsonResponse({ version: "0.40.21" });
    if (url.endsWith("/api/tags")) return jsonResponse({
      models: [{ name: "qwen2.5-coder:7b", size: 4_700_000_000, digest: "sha256:test" }]
    });
    throw new Error(`Unexpected URL: ${url}`);
  };
  const status = { endpoint: DEFAULT_OLLAMA_ENDPOINT };
  const result = await testConnection(status, { fetchImpl, timeoutMs: 100 });
  assert.equal(result.status, "API_REACHABLE");
  assert.equal(result.verified, true);
  assert.equal(result.modelCount, 1);
});

test("testConnection fails closed when the loopback service is unavailable", async () => {
  const status = { endpoint: DEFAULT_OLLAMA_ENDPOINT };
  const result = await testConnection(status, {
    fetchImpl: async () => { throw new Error("ECONNREFUSED"); },
    timeoutMs: 100
  });
  assert.equal(result.status, "UNAVAILABLE");
  assert.equal(result.verified, false);
  assert.deepEqual(result.models, []);
});

test("listModels normalizes model metadata", async () => {
  const result = await listModels({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, {
    fetchImpl: async () => jsonResponse({
      models: [{ name: "tiny:test", size: 1234, modified_at: "2026-12-05T00:00:00Z", details: { family: "test" } }]
    }),
    timeoutMs: 100
  });
  assert.equal(result.reachable, true);
  assert.equal(result.models[0].name, "tiny:test");
  assert.equal(result.models[0].size, 1234);
  assert.equal(result.models[0].details.family, "test");
});

test("generate sends a small explicit request and validates the response", async () => {
  const result = await generate({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, "tiny:test", "Return OK.", {
    fetchImpl: async (url, options) => {
      assert.equal(url, `${DEFAULT_OLLAMA_ENDPOINT}/api/generate`);
      assert.equal(options.method, "POST");
      const body = JSON.parse(options.body);
      assert.equal(body.model, "tiny:test");
      assert.equal(body.stream, false);
      return jsonResponse({ response: "OK", done: true, eval_count: 2 });
    },
    timeoutMs: 100
  });
  assert.equal(result.response, "OK");
  assert.equal(result.done, true);
});

test("generate supports bounded non-thinking requests for compact local analysis", async () => {
  const result = await generate({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, "qwen3:4b", "Return four keywords.", {
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.options.num_predict, 128);
      assert.equal(body.think, false);
      assert.equal(body.format, "json");
      return jsonResponse({ response: "input validation secrets testing", eval_count: 7 });
    },
    numPredict: 128,
    think: false,
    format: "json",
    timeoutMs: 100
  });
  assert.equal(result.evalCount, 7);
});

test("generate requires a model and prompt", async () => {
  await assert.rejects(generate({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, "", "prompt"), /model name/i);
  await assert.rejects(generate({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, "tiny:test", ""), /prompt/i);
});

test("embed sends bounded local inputs and validates returned vectors", async () => {
  const result = await embed({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, "nomic-embed-text:latest", ["auth guidance", "test guidance"], {
    fetchImpl: async (url, options) => {
      assert.equal(url, `${DEFAULT_OLLAMA_ENDPOINT}/api/embed`);
      assert.equal(options.method, "POST");
      const body = JSON.parse(options.body);
      assert.equal(body.model, "nomic-embed-text:latest");
      assert.deepEqual(body.input, ["auth guidance", "test guidance"]);
      return jsonResponse({ embeddings: [[1, 0], [0, 1]], prompt_eval_count: 2 });
    },
    timeoutMs: 100
  });
  assert.deepEqual(result.embeddings, [[1, 0], [0, 1]]);
  assert.equal(result.promptEvalCount, 2);
});

test("embed rejects invalid or mismatched embedding responses", async () => {
  await assert.rejects(embed({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, "nomic-embed-text:latest", "text", {
    fetchImpl: async () => jsonResponse({ embeddings: [] }),
    timeoutMs: 100
  }), /invalid embedding response/i);
  await assert.rejects(embed({ endpoint: DEFAULT_OLLAMA_ENDPOINT }, "nomic-embed-text:latest", "text", {
    fetchImpl: async () => jsonResponse({ embeddings: [[1, Number.NaN]] }),
    timeoutMs: 100
  }), /invalid embedding vector/i);
});

test("non-loopback HTTP endpoints are refused", () => {
  assert.throws(() => detect({ endpoint: "http://example.com:11434" }), /loopback/i);
});

test("healthCheck separates executable, runtime, and model evidence", async () => {
  const fetchImpl = async (url) => url.endsWith("/api/version")
    ? jsonResponse({ version: "0.40.21" })
    : jsonResponse({ models: [] });
  const result = await healthCheck({
    spawn: () => ({ status: 1, stdout: "", stderr: "" }),
    fetchImpl,
    timeoutMs: 100
  });
  assert.equal(result.provider, "ollama");
  assert.equal(result.detected, false);
  assert.equal(result.runtime.reachable, true);
  assert.equal(result.models.length, 0);
  assert.equal(result.capabilities.textGeneration, true);
});

test("capability reporting never claims untested coding or structured-output support", () => {
  const result = inspectCapabilities(
    { reachable: true },
    { reachable: true, models: [{ name: "test:model" }] }
  );
  assert.equal(result.structuredOutput, false);
  assert.equal(result.codingAssistance, false);
  assert.equal(result.contextHandling, false);
  assert.match(result.caveat, /live/i);
});

test("CLI disconnect subcommand parses without changing configuration", async () => {
  let output = "";
  const exitCode = await runCli(["ollama", "disconnect"], {
    stdout: (text) => { output += text; },
    stderr: () => {}
  });
  assert.equal(exitCode, 0);
  const report = JSON.parse(output);
  assert.equal(report.provider, "ollama");
  assert.equal(report.status, "DISCONNECTED");
  assert.equal(report.configurationChanged, false);
});
