#!/usr/bin/env node
import path from "node:path";
import { pathToFileURL } from "node:url";
import { discoverAgents } from "./discover-agents.mjs";
import { setupWorkspace, connectProject } from "./setup.mjs";
import { verifyAgents } from "./verify-agents.mjs";
import { applySync, planSync, rollbackSync, pushSync, verifySync } from "./sync.mjs";
import { detect as detectOllama, healthCheck as ollamaHealthCheck, generate as ollamaGenerateRequest, embed as ollamaEmbedRequest, testConnection as testOllamaConnection } from "./ollama-adapter.mjs";
import { createKnowledgeBrain } from "./knowledge-brain.mjs";

const USAGE = `Usage:
  node src/cli.mjs setup --workspace <absolute-path> --project-name <name> --knowledge-source <absolute-path> --confirm [--agents codex,copilot,claude]
  node src/cli.mjs connect --target <absolute-project-path> --knowledge-source <absolute-path> --confirm
  node src/cli.mjs discover
  node src/cli.mjs verify [codex,copilot,claude]
  node src/cli.mjs sync-plan --source <absolute-source> --target <absolute-repository> --candidates <comma-separated-relative-paths>
  node src/cli.mjs sync-apply --source <absolute-source> --target <absolute-repository> --candidates <comma-separated-relative-paths> --authorize [--commit]
  node src/cli.mjs sync-rollback --target <absolute-repository> --commit <sha> --authorize
  node src/cli.mjs sync-push --target <absolute-repository> --remote <name> --branch <name> --authorize
  node src/cli.mjs sync-verify --target <absolute-repository> --commit <sha>
  node src/cli.mjs ollama status
  node src/cli.mjs ollama models
  node src/cli.mjs ollama doctor
  node src/cli.mjs ollama test [--model <name>]
  node src/cli.mjs ollama connect
  node src/cli.mjs ollama disconnect
  node src/cli.mjs brain status [--knowledge-root <absolute-path>]
  node src/cli.mjs brain index [--knowledge-root <absolute-path>] [--ollama-model <name>] [--embedding-model <name>] [--force]
  node src/cli.mjs brain update [--knowledge-root <absolute-path>]
  node src/cli.mjs brain search "<task>" [--knowledge-root <absolute-path>] [--limit <number>] [--project-context "<text>"]
  node src/cli.mjs brain inspect [--knowledge-root <absolute-path>]
  node src/cli.mjs brain benchmark "<task>" [--knowledge-root <absolute-path>]
  node src/cli.mjs brain doctor [--knowledge-root <absolute-path>]
  node src/cli.mjs brain rebuild [--knowledge-root <absolute-path>]`;

function parse(argv) {
  if (argv[0] === "--help") return { help: true };
  const command = argv[0];
  if (!command) throw new Error("A supported command is required.");
  if (command === "ollama") {
    const subcommand = argv[1];
    if (!subcommand) throw new Error("An Ollama subcommand is required.");
    const options = {};
    for (let index = 2; index < argv.length; index += 1) {
      const token = argv[index];
      if (!token.startsWith("--")) throw new Error("Unexpected positional argument.");
      const equalAt = token.indexOf("=");
      const name = equalAt >= 0 ? token.slice(0, equalAt) : token;
      if (equalAt >= 0) options[name.slice(2)] = token.slice(equalAt + 1);
      else {
        const value = argv[++index];
        if (!value || value.startsWith("--")) throw new Error(`Missing value for ${name}.`);
        options[name.slice(2)] = value;
      }
    }
    return { command, subcommand, options };
  }
  if (command === "brain") {
    const subcommand = argv[1];
    if (!subcommand) {
      throw new Error([
        "A brain subcommand is required.",
        "Read-only first run: npm run brain -- status",
        "Search: npm run brain -- search \"<task>\"",
        "Index: npm run brain -- index"
      ].join("\n"));
    }
    const options = {};
    for (let index = 2; index < argv.length; index += 1) {
      const token = argv[index];
      if (!token.startsWith("--")) {
        options.query = options.query ? `${options.query} ${token}` : token;
        continue;
      }
      const equalAt = token.indexOf("=");
      const name = equalAt >= 0 ? token.slice(0, equalAt) : token;
      if (equalAt >= 0) options[name.slice(2)] = token.slice(equalAt + 1);
      else if (token === "--force") options.force = true;
      else {
        const value = argv[++index];
        if (!value || value.startsWith("--")) throw new Error(`Missing value for ${name}.`);
        options[name.slice(2)] = value;
      }
    }
    return { command, subcommand, options };
  }
  const options = {};
  for (let index = 1; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) throw new Error("Unexpected positional argument.");
    const equalAt = token.indexOf("=");
    const name = equalAt >= 0 ? token.slice(0, equalAt) : token;
    if (equalAt >= 0) options[name.slice(2)] = token.slice(equalAt + 1);
    else if (["--confirm", "--authorize", "--commit"].includes(token)) options[token.slice(2)] = true;
    else {
      const value = argv[++index];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${name}.`);
      options[name.slice(2)] = value;
    }
  }
  return { command, options };
}

export async function runCli(argv = process.argv.slice(2), io = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text)
}) {
  try {
    const parsed = parse(argv);
    if (parsed.help) {
      io.stdout(`${USAGE}\n`);
      return 0;
    }
    if (parsed.command === "discover") {
      io.stdout(`${JSON.stringify(discoverAgents(), null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "verify") {
      const names = parsed.options.names ? parsed.options.names.split(",").map((item) => item.trim()) : ["codex", "copilot", "claude"];
      io.stdout(`${JSON.stringify(verifyAgents(names), null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "sync-plan") {
      const candidates = (parsed.options.candidates || "").split(",").map((item) => item.trim()).filter(Boolean);
      const result = await planSync(parsed.options.source, parsed.options.target, candidates);
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "sync-apply") {
      if (!parsed.options.authorize) throw new Error("--authorize is required.");
      const candidates = (parsed.options.candidates || "").split(",").map((item) => item.trim()).filter(Boolean);
      const result = await applySync(parsed.options.source, parsed.options.target, candidates, { authorize: true, createCommit: Boolean(parsed.options.commit) });
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "sync-rollback") {
      if (!parsed.options.authorize) throw new Error("--authorize is required.");
      const result = await rollbackSync(parsed.options.target, parsed.options.commit);
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "sync-push") {
      if (!parsed.options.authorize) throw new Error("--authorize is required.");
      const result = await pushSync(parsed.options.target, {
        authorize: true,
        remote: parsed.options.remote || "origin",
        branch: parsed.options.branch || "main"
      });
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "sync-verify") {
      const result = await verifySync(parsed.options.target, parsed.options.commit);
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "brain") {
      const knowledgeRoot = parsed.options["knowledge-root"] ? path.resolve(parsed.options["knowledge-root"]) : process.cwd();
      const ollamaStatus = detectOllama();
      const selectedEmbeddingModel = parsed.options["embedding-model"] || (parsed.options["ollama-model"] ? "nomic-embed-text:latest" : null);
      const brain = createKnowledgeBrain(knowledgeRoot, {
        embeddingModel: selectedEmbeddingModel,
        ollamaEmbed: selectedEmbeddingModel ? (model, input) => ollamaEmbedRequest(ollamaStatus, model, input) : null,
        ollamaGenerate: parsed.options["ollama-model"] ? (model, prompt) => ollamaGenerateRequest(ollamaStatus, model, prompt) : null
      });
      const subcommand = parsed.subcommand;
      if (subcommand === "status" || subcommand === "inspect") {
        io.stdout(`${JSON.stringify(await brain.status(), null, 2)}\n`);
        return 0;
      }
      if (subcommand === "index" || subcommand === "update" || subcommand === "rebuild") {
        const result = subcommand === "rebuild"
          ? await brain.rebuild()
          : await brain.rebuildIndex({
              force: subcommand === "rebuild" || Boolean(parsed.options.force),
              ollamaEmbed: selectedEmbeddingModel ? (model, input) => ollamaEmbedRequest(ollamaStatus, model, input) : null,
              embeddingModel: selectedEmbeddingModel,
              ollamaGenerate: parsed.options["ollama-model"] ? (model, prompt) => ollamaGenerateRequest(ollamaStatus, model, prompt) : null,
              model: parsed.options["ollama-model"] || null,
              maxOllamaSummaries: 5
            });
        io.stdout(`${JSON.stringify(result, null, 2)}\n`);
        return 0;
      }
      if (subcommand === "search") {
        if (!parsed.options.query) throw new Error("A task or query is required.");
        const limit = parsed.options.limit ? Number(parsed.options.limit) : 5;
        if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error("--limit must be an integer from 1 to 20.");
        io.stdout(`${JSON.stringify(await brain.search(parsed.options.query, {
          limit,
          projectContext: parsed.options["project-context"] || ""
        }), null, 2)}\n`);
        return 0;
      }
      if (subcommand === "benchmark") {
        if (!parsed.options.query) throw new Error("A task or query is required.");
        io.stdout(`${JSON.stringify(await brain.benchmark(parsed.options.query), null, 2)}\n`);
        return 0;
      }
      if (subcommand === "doctor") {
        io.stdout(`${JSON.stringify({
          brain: await brain.status(),
          ollama: await ollamaHealthCheck(),
          recommendation: "Run brain index explicitly; never run it automatically with model processing."
        }, null, 2)}\n`);
        return 0;
      }
      throw new Error("Supported brain subcommands: status, index, update, search, inspect, benchmark, doctor, rebuild.");
    }
    if (parsed.command === "ollama") {
      const subcommand = parsed.subcommand;
      if (subcommand === "status") {
        const status = detectOllama();
        const connection = await testOllamaConnection(status);
        io.stdout(`${JSON.stringify({ provider: "ollama", ...status, connection }, null, 2)}\n`);
        return 0;
      }
      if (subcommand === "models") {
        const status = detectOllama();
        const result = await ollamaHealthCheck();
        io.stdout(`${JSON.stringify({ provider: "ollama", executable: status.executable, version: status.version, endpoint: status.endpoint, models: result.models, runtime: result.runtime }, null, 2)}\n`);
        return 0;
      }
      if (subcommand === "doctor") {
        io.stdout(`${JSON.stringify(await ollamaHealthCheck(), null, 2)}\n`);
        return 0;
      }
      if (subcommand === "test") {
        if (!parsed.options.model) throw new Error("--model is required for Ollama generation tests.");
        const status = detectOllama();
        const result = await ollamaGenerateRequest(status, parsed.options.model, "Reply with exactly: AI-SKILLS local provider check.");
        io.stdout(`${JSON.stringify({ provider: "ollama", status: "FUNCTIONALLY_VERIFIED", model: parsed.options.model, result }, null, 2)}\n`);
        return 0;
      }
      if (subcommand === "connect") {
        const status = detectOllama();
        const connection = await testOllamaConnection(status);
        io.stdout(`${JSON.stringify({
          provider: "ollama",
          status: connection.verified ? "DETECTED_API_REACHABLE" : "NEEDS_USER_ACTION",
          configurationChanged: false,
          connection
        }, null, 2)}\n`);
        return 0;
      }
      if (subcommand === "disconnect") {
        io.stdout(`${JSON.stringify({
          provider: "ollama",
          status: "DISCONNECTED",
          configurationChanged: false,
          reason: "Ollama local runtime configuration was not changed."
        }, null, 2)}\n`);
        return 0;
      }
      throw new Error("Supported Ollama subcommands: status, models, doctor, test, connect, disconnect.");
    }
    if (parsed.command === "setup") {
      if (!parsed.options.confirm) throw new Error("--confirm is required.");
      const requested = parsed.options.agents ? new Set(parsed.options.agents.split(",").map((item) => item.trim()).filter(Boolean)) : null;
      const discovered = discoverAgents();
      const selected = {};
      for (const [name, status] of Object.entries(discovered)) selected[name] = status.detected && (!requested || requested.has(name)) ? status : { ...status, detected: false };
      const ollama = await ollamaHealthCheck();
      const result = await setupWorkspace({
        workspace: parsed.options.workspace,
        projectName: parsed.options["project-name"],
        knowledgeSource: parsed.options["knowledge-source"]
      }, { confirm: true, agents: selected, providers: { ollama } });
      result.ollama = ollama;
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    if (parsed.command === "connect") {
      if (!parsed.options.confirm) throw new Error("--confirm is required.");
      const result = await connectProject({
        target: parsed.options.target,
        knowledgeSource: parsed.options["knowledge-source"]
      }, { confirm: true });
      io.stdout(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    throw new Error("A supported command is required.");
  } catch (error) {
    io.stderr(`${error instanceof Error ? error.message : "Unexpected failure"}\n${USAGE}\n`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await runCli();
}
