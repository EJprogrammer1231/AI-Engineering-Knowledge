#!/usr/bin/env node
import path from "node:path";
import { pathToFileURL } from "node:url";
import { discoverAgents } from "./discover-agents.mjs";
import { setupWorkspace, connectProject } from "./setup.mjs";

const USAGE = `Usage:
  node src/cli.mjs setup --workspace <absolute-path> --project-name <name> --knowledge-source <absolute-path> --confirm [--agents codex,copilot,claude]
  node src/cli.mjs connect --target <absolute-project-path> --knowledge-source <absolute-path> --confirm
  node src/cli.mjs discover`;

function parse(argv) {
  if (argv[0] === "--help") return { help: true };
  const command = argv[0];
  if (!command) throw new Error("A supported command is required.");
  const options = {};
  for (let index = 1; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) throw new Error("Unexpected positional argument.");
    const equalAt = token.indexOf("=");
    const name = equalAt >= 0 ? token.slice(0, equalAt) : token;
    if (equalAt >= 0) options[name.slice(2)] = token.slice(equalAt + 1);
    else if (token === "--confirm") options.confirm = true;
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
    if (parsed.command === "setup") {
      if (!parsed.options.confirm) throw new Error("--confirm is required.");
      const requested = parsed.options.agents ? new Set(parsed.options.agents.split(",").map((item) => item.trim()).filter(Boolean)) : null;
      const discovered = discoverAgents();
      const selected = {};
      for (const [name, status] of Object.entries(discovered)) selected[name] = status.detected && (!requested || requested.has(name)) ? status : { ...status, detected: false };
      const result = await setupWorkspace({
        workspace: parsed.options.workspace,
        projectName: parsed.options["project-name"],
        knowledgeSource: parsed.options["knowledge-source"]
      }, { confirm: true, agents: selected });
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
