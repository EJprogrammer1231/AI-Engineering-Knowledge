import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { discoverAgents } from "../src/discover-agents.mjs";
import { setupWorkspace, connectProject } from "../src/setup.mjs";

test("first-time setup creates a project and sibling knowledge copy without overwriting", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-installer-"));
  const workspace = path.join(root, "workspace");
  const source = path.join(root, "source");
  await mkdir(source, { recursive: true });
  await mkdir(path.join(source, "00-core"), { recursive: true });
  await writeFile(path.join(source, "00-core", "contract.md"), "# Contract\n", "utf8");
  await mkdir(path.join(workspace, "demo"), { recursive: true });
  await writeFile(path.join(workspace, "demo", "README.md"), "Keep existing README\n", "utf8");
  try {
    const result = await setupWorkspace({
      workspace,
      projectName: "demo",
      knowledgeSource: source
    }, {
      confirm: true,
      agents: {
        copilot: { detected: true },
        codex: { detected: false },
        claude: { detected: false }
      }
    });
    assert.equal(result.status, "SUCCEEDED");
    assert.equal(await readFile(path.join(workspace, "demo", "README.md"), "utf8"), "Keep existing README\n");
    assert.equal(await readFile(path.join(workspace, "AI-SKILLS", "00-core", "contract.md"), "utf8"), "# Contract\n");
    assert.equal(await readFile(path.join(workspace, "demo", "AGENTS.md"), "utf8").then((value) => value.includes("AI-SKILLS")), true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("connect preserves existing sibling knowledge files", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-connect-"));
  const target = path.join(root, "project");
  const source = path.join(root, "source");
  await mkdir(path.join(target, "AI-SKILLS"), { recursive: true });
  await mkdir(source, { recursive: true });
  await writeFile(path.join(target, "AI-SKILLS", "README.md"), "Local modification\n", "utf8");
  await writeFile(path.join(source, "README.md"), "Central version\n", "utf8");
  try {
    const result = await connectProject({ target, knowledgeSource: source }, { confirm: true });
    assert.equal(result.status, "SUCCEEDED");
    assert.equal(await readFile(path.join(target, "AI-SKILLS", "README.md"), "utf8"), "Local modification\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("setup requires confirmation and invalid names fail closed", async () => {
  await assert.rejects(setupWorkspace({
    workspace: "C:\\\\temp",
    projectName: "demo",
    knowledgeSource: "C:\\\\source"
  }), /confirmation/i);
  await assert.rejects(setupWorkspace({
    workspace: "C:\\\\temp",
    projectName: "../unsafe",
    knowledgeSource: "C:\\\\source"
  }, { confirm: true }), /Project name|UNC|traversal/i);
});

test("agent discovery reports detected evidence and never verifies integration", () => {
  const result = discoverAgents({
    home: "C:\\\\Users\\User",
    spawn: () => ({ status: 1, stdout: "" })
  });
  for (const status of Object.values(result)) {
    assert.equal(status.integrationStatus, "NOT_VERIFIED");
  }
});
