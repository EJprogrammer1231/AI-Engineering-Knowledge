import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runCli } from "../src/cli.mjs";
import { startProject, validateProjectName } from "../src/project-start.mjs";

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "ake-project-start-"));
  const engineRoot = path.join(root, "agent-knowledge-engine");
  await mkdir(path.join(engineRoot, "knowledge-updater", "src"), { recursive: true });
  await mkdir(path.join(engineRoot, "node_modules", "@diaryx", "fig"), { recursive: true });
  await mkdir(path.join(engineRoot, "node_modules", "@diaryx", "fig-toml"), { recursive: true });
  await writeFile(path.join(engineRoot, "knowledge-updater", "src", "mcp-server.mjs"), "// test MCP server\n", "utf8");
  await writeFile(path.join(engineRoot, "node_modules", "@diaryx", "fig", "package.json"), JSON.stringify({ version: "7.0.0" }), "utf8");
  await writeFile(path.join(engineRoot, "node_modules", "@diaryx", "fig-toml", "package.json"), JSON.stringify({ version: "7.0.0" }), "utf8");
  return { root, engineRoot, workspaceRoot: root };
}

function promptAnswers(answers) {
  const pending = [...answers];
  const questions = [];
  return {
    questions,
    ask: async (question) => {
      questions.push(question);
      assert.ok(pending.length, `Unexpected prompt: ${question}`);
      return pending.shift();
    },
    remaining: () => pending.length
  };
}

async function runSetup(context, answers) {
  let output = "";
  const prompts = promptAnswers(answers);
  const result = await startProject({
    engineRoot: context.engineRoot,
    ask: prompts.ask,
    output: (chunk) => { output += chunk; }
  });
  return { result, output, prompts };
}

test("project names reject traversal, Windows reserved names, and invalid characters", () => {
  assert.equal(validateProjectName("my-app_2.0"), "my-app_2.0");
  for (const name of ["", "..", "../outside", "a\\b", "CON", "con.txt", "AUX", "COM1", "COM¹", "LPT³", "name.", "has space", "équipe"]) {
    assert.throws(() => validateProjectName(name));
  }
});

test("creates sibling projects connected to the one engine checkout without copying skills", async () => {
  const context = await fixture();
  try {
    const { result, output, prompts } = await runSetup(context, ["billing-app", "1,3"]);
    assert.equal(result.status, "CONFIGURED");
    assert.deepEqual(result.selectedAgents, ["copilot", "claude"]);
    assert.equal(result.hostConnection, "NOT_VERIFIED");
    assert.equal(prompts.remaining(), 0);
    assert.equal(prompts.questions.length, 2);
    const config = JSON.parse(await readFile(path.join(context.root, "billing-app", ".mcp.json"), "utf8"));
    assert.deepEqual(Object.keys(config.mcpServers), ["agentKnowledgeEngine"]);
    assert.deepEqual(config.mcpServers.agentKnowledgeEngine, {
      type: "stdio",
      command: "node",
      args: [path.join(context.engineRoot, "knowledge-updater", "src", "mcp-server.mjs")],
      env: { AI_SKILLS_ENABLE_MCP_WRITES: "0" }
    });
    assert.equal(await readFile(path.join(context.root, "billing-app", ".github", "copilot-instructions.md"), "utf8").then((text) => text.includes("search_knowledge")), true);
    assert.equal(await readFile(path.join(context.root, "billing-app", "CLAUDE.md"), "utf8").then((text) => text.includes("brain_search")), true);
    await assert.rejects(readFile(path.join(context.root, "billing-app", "AI-SKILLS")));
    await assert.rejects(readFile(path.join(context.root, "billing-app", "agent-knowledge-engine")));
    assert.match(output, /Set-Location -LiteralPath/);
    assert.match(output, /live MCP connection have not been verified/i);
    assert.equal(result.changeDirectoryCommand, `Set-Location -LiteralPath '${path.join(context.root, "billing-app")}'`);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});
test("creates Codex TOML while preserving unrelated configuration and comments", async () => {
  const context = await fixture();
  try {
    await mkdir(path.join(context.root, "codex-app", ".codex"), { recursive: true });
    const configPath = path.join(context.root, "codex-app", ".codex", "config.toml");
    await writeFile(configPath, "# keep this comment\nmodel = \"gpt-test\"\n\n[mcp_servers.existing]\ncommand = \"other\"\nargs = []\n", "utf8");
    const { result } = await runSetup(context, ["codex-app", "2"]);
    assert.equal(result.status, "CONFIGURED");
    const config = await readFile(configPath, "utf8");
    assert.match(config, /# keep this comment/);
    assert.match(config, /model = "gpt-test"/);
    assert.match(config, /\[mcp_servers\.existing\]/);
    assert.match(config, /\[mcp_servers\.agentKnowledgeEngine\]/);
    assert.match(config, /enabled_tools = \["search_knowledge",\s*"brain_search",\s*"brain_status"\]/);
    assert.match(config, /AI_SKILLS_ENABLE_MCP_WRITES = "0"/);
    assert.equal(await readFile(path.join(context.root, "codex-app", "AGENTS.md"), "utf8").then((text) => text.includes("Agent Knowledge Engine")), true);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("creates all selected agent files once and preserves existing unrelated project files", async () => {
  const context = await fixture();
  try {
    const project = path.join(context.root, "existing-app");
    await mkdir(project, { recursive: true });
    await writeFile(path.join(project, "notes.txt"), "user-owned\n", "utf8");
    await writeFile(path.join(project, "AGENTS.md"), "custom Codex rules\n", "utf8");
    const { result } = await runSetup(context, ["existing-app", "4"]);
    assert.equal(result.status, "CONFIGURED");
    assert.deepEqual(result.preservedPaths, [path.join(project, "AGENTS.md")]);
    assert.equal(await readFile(path.join(project, "notes.txt"), "utf8"), "user-owned\n");
    assert.equal(await readFile(path.join(project, "AGENTS.md"), "utf8"), "custom Codex rules\n");
    assert.ok(result.createdPaths.includes(path.join(project, ".mcp.json")));
    assert.ok(result.createdPaths.includes(path.join(project, ".codex", "config.toml")));
    assert.ok(result.createdPaths.includes(path.join(project, "CLAUDE.md")));
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("rerunning the wizard is idempotent for generated configuration", async () => {
  const context = await fixture();
  try {
    await runSetup(context, ["repeat-app", "1,2,3"]);
    const second = await runSetup(context, ["repeat-app", "1,2,3"]);
    assert.equal(second.result.status, "CONFIGURED");
    assert.deepEqual(second.result.updatedPaths, []);
    assert.deepEqual(second.result.unchangedPaths.map((file) => path.basename(file)).sort(), [".mcp.json", "config.toml"]);
    assert.deepEqual(second.result.preservedPaths.map((file) => path.basename(file)).sort(), ["AGENTS.md", "CLAUDE.md", "copilot-instructions.md"]);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("conflict consent replaces only the named JSON MCP entry", async () => {
  const context = await fixture();
  try {
    const project = path.join(context.root, "conflict-app");
    await mkdir(project, { recursive: true });
    const filePath = path.join(project, ".mcp.json");
    await writeFile(filePath, `${JSON.stringify({ otherServer: { command: "leave-me" }, mcpServers: { agentKnowledgeEngine: { command: "old" }, existing: { command: "keep" } } }, null, 2)}\n`, "utf8");
    const { result, prompts } = await runSetup(context, ["conflict-app", "1", "REPLACE"]);
    assert.equal(result.updatedPaths.includes(filePath), true);
    assert.match(prompts.questions[2], /replace only that entry/i);
    const config = JSON.parse(await readFile(filePath, "utf8"));
    assert.deepEqual(config.otherServer, { command: "leave-me" });
    assert.deepEqual(config.mcpServers.existing, { command: "keep" });
    assert.equal(config.mcpServers.agentKnowledgeEngine.command, "node");
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("declining an MCP conflict leaves the project and conflicting file untouched", async () => {
  const context = await fixture();
  try {
    const project = path.join(context.root, "decline-app");
    await mkdir(project, { recursive: true });
    const filePath = path.join(project, ".mcp.json");
    const original = '{"mcpServers":{"agentKnowledgeEngine":{"command":"custom"}}}\n';
    await writeFile(filePath, original, "utf8");
    await assert.rejects(runSetup(context, ["decline-app", "1", "no"]), /cancelled/i);
    assert.equal(await readFile(filePath, "utf8"), original);
    await assert.rejects(readFile(path.join(project, ".github", "copilot-instructions.md")));
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("Codex conflict consent replaces only its MCP table and preserves other tables and comments", async () => {
  const context = await fixture();
  try {
    const project = path.join(context.root, "codex-conflict");
    await mkdir(path.join(project, ".codex"), { recursive: true });
    const filePath = path.join(project, ".codex", "config.toml");
    await writeFile(filePath, "# keep global project setting\nmodel = \"test-model\"\n\n[mcp_servers.agentKnowledgeEngine]\ncommand = \"old\"\nargs = []\n\n[mcp_servers.keep]\ncommand = \"other\"\n", "utf8");
    const { result } = await runSetup(context, ["codex-conflict", "2", "REPLACE"]);
    assert.equal(result.updatedPaths.includes(filePath), true);
    const config = await readFile(filePath, "utf8");
    assert.match(config, /# keep global project setting/);
    assert.match(config, /model = "test-model"/);
    assert.match(config, /\[mcp_servers\.keep\]/);
    assert.match(config, /command = "other"/);
    assert.match(config, /\[mcp_servers\.agentKnowledgeEngine\]/);
    assert.match(config, /AI_SKILLS_ENABLE_MCP_WRITES = "0"/);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("invalid MCP JSON and missing engine dependencies fail before project files are written", async () => {
  const context = await fixture();
  try {
    const project = path.join(context.root, "bad-json");
    await mkdir(project, { recursive: true });
    await writeFile(path.join(project, ".mcp.json"), "{ broken", "utf8");
    await assert.rejects(runSetup(context, ["bad-json", "1"]), /valid JSON/i);
    await assert.rejects(readFile(path.join(project, ".github", "copilot-instructions.md")));

    await rm(path.join(context.engineRoot, "node_modules", "@diaryx", "fig-toml"), { recursive: true, force: true });
    await assert.rejects(runSetup(context, ["dependency-failure", "1"]), /npm ci/i);
    await assert.rejects(readFile(path.join(context.root, "dependency-failure")));
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("duplicate JSON object keys are rejected before they can be normalized", async () => {
  const context = await fixture();
  try {
    const project = path.join(context.root, "duplicate-json");
    await mkdir(project, { recursive: true });
    const filePath = path.join(project, ".mcp.json");
    const original = '{"mcpServers":{"agentKnowledgeEngine":{"command":"one"},"agentKnowledgeEngine":{"command":"two"}}}\n';
    await writeFile(filePath, original, "utf8");
    await assert.rejects(runSetup(context, ["duplicate-json", "1"]), /duplicate JSON key/i);
    assert.equal(await readFile(filePath, "utf8"), original);
    await assert.rejects(readFile(path.join(project, ".github", "copilot-instructions.md")));
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("malformed Codex TOML stops before instruction files are written", async () => {
  const context = await fixture();
  try {
    const project = path.join(context.root, "bad-toml");
    await mkdir(path.join(project, ".codex"), { recursive: true });
    await writeFile(path.join(project, ".codex", "config.toml"), "[mcp_servers\ncommand = \"broken\"\n", "utf8");
    await assert.rejects(runSetup(context, ["bad-toml", "2"]), /TOML parsing failed/i);
    await assert.rejects(readFile(path.join(project, "AGENTS.md")));
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("cancel and invalid prompt choices do not write project files", async () => {
  const context = await fixture();
  try {
    const cancelled = await runSetup(context, ["q"]);
    assert.equal(cancelled.result.status, "CANCELLED");
    const invalid = await runSetup(context, ["../outside", "valid-app", "9", "2"]);
    assert.equal(invalid.result.projectName, "valid-app");
    assert.match(invalid.output, /Use 1-64 letters/);
    assert.match(invalid.output, /Choose 1, 2, 3, 4, or q/);
    await assert.rejects(readFile(path.join(context.root, "outside")));
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("reparse project paths are rejected when the platform can create a junction", async (t) => {
  const { symlink } = await import("node:fs/promises");
  const context = await fixture();
  try {
    const external = await mkdtemp(path.join(os.tmpdir(), "ake-project-start-external-"));
    const link = path.join(context.root, "linked-app");
    try {
      await symlink(external, link, "junction");
    } catch (error) {
      await rm(external, { recursive: true, force: true });
      if (["EPERM", "EACCES", "ENOTSUP", "EINVAL"].includes(error.code)) {
        t.skip(`junction creation is unavailable: ${error.code}`);
        return;
      }
      throw error;
    }
    await assert.rejects(runSetup(context, ["linked-app", "1"]), /unsafe directory path/i);
    await rm(external, { recursive: true, force: true });
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test("a reparse point inside an existing project is rejected before reading its config", async (t) => {
  const { symlink } = await import("node:fs/promises");
  const context = await fixture();
  const external = await mkdtemp(path.join(os.tmpdir(), "ake-project-start-external-config-"));
  try {
    const project = path.join(context.root, "linked-config-app");
    await mkdir(project, { recursive: true });
    await writeFile(path.join(external, "config.toml"), "# outside file\n", "utf8");
    try {
      await symlink(external, path.join(project, ".codex"), "junction");
    } catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP", "EINVAL"].includes(error.code)) {
        t.skip(`junction creation is unavailable: ${error.code}`);
        return;
      }
      throw error;
    }
    await assert.rejects(runSetup(context, ["linked-config-app", "2"]), /unsafe directory path/i);
    assert.equal(await readFile(path.join(external, "config.toml"), "utf8"), "# outside file\n");
    await assert.rejects(readFile(path.join(project, "AGENTS.md")));
  } finally {
    await rm(external, { recursive: true, force: true });
    await rm(context.root, { recursive: true, force: true });
  }
});

test("CLI exposes project:start and rejects the removed setup:project interface", async () => {
  const context = await fixture();
  try {
    const rootPackage = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
    assert.equal(rootPackage.scripts["project:start"], "node universal-installer/src/cli.mjs project:start");
    assert.equal(Object.hasOwn(rootPackage.scripts, "setup:project"), false);
    assert.equal(Object.hasOwn(rootPackage.scripts, "setup"), false);
    const answers = promptAnswers(["cli-app", "2"]);
    let output = "";
    const code = await runCli(["project:start"], {
      engineRoot: context.engineRoot,
      prompt: answers.ask,
      stdout: (chunk) => { output += chunk; },
      stderr: (chunk) => { output += chunk; }
    });
    assert.equal(code, 0);
    assert.match(output, /cli-app/);
    const old = await runCli(["setup", "--workspace", "C:\\work"], {
      stdout: (chunk) => { output += chunk; },
      stderr: (chunk) => { output += chunk; }
    });
    assert.equal(old, 2);
    assert.doesNotMatch(output, /--knowledge-source/);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});\n