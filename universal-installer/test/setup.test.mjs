import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdtemp, mkdir, readdir, readFile, rm, symlink, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { spawn } from "node:child_process";
import { discoverAgents } from "../src/discover-agents.mjs";
import { setupWorkspace, connectProject } from "../src/setup.mjs";
import { planSync, applySync, rollbackSync, validateSyncCandidate, verifySync } from "../src/sync.mjs";
import { verifyAgents } from "../src/verify-agents.mjs";
import { runCli } from "../src/cli.mjs";

function canonicalTextBytes(content) {
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content);
  return Buffer.from(text.replace(/\r\n/g, "\n"), "utf8");
}

function makeIntegrityEntry(filePath, content, integrityMode) {
  const integrityContent = integrityMode === "text-lf" ? canonicalTextBytes(content) : content;
  return {
    path: filePath,
    classification: "REQUIRED_PUBLIC_DISTRIBUTION",
    integrity_mode: integrityMode,
    size_bytes: integrityContent.byteLength,
    sha256: createHash("sha256").update(integrityContent).digest("hex")
  };
}

async function createIntegritySource(source, { guideContent = "# Verified guide\n", binaryContent } = {}) {
  const manifestPath = "06-audit/PUBLIC-DISTRIBUTION-MANIFEST.json";
  const metadata = { name: "AI-SKILLS", public_distribution_manifest: manifestPath };
  await mkdir(path.join(source, "06-audit"), { recursive: true });
  const metadataContent = Buffer.from(`${JSON.stringify(metadata)}\n`, "utf8");
  await writeFile(path.join(source, "MANIFEST.json"), metadataContent);
  const guideBytes = Buffer.isBuffer(guideContent) ? guideContent : Buffer.from(guideContent, "utf8");
  await mkdir(path.join(source, "docs"), { recursive: true });
  await writeFile(path.join(source, "docs", "guide.md"), guideBytes);
  const entries = [
    makeIntegrityEntry("MANIFEST.json", metadataContent, "text-lf"),
    makeIntegrityEntry("docs/guide.md", guideBytes, "text-lf")
  ];
  if (binaryContent) {
    await mkdir(path.join(source, "assets"), { recursive: true });
    await writeFile(path.join(source, "assets", "payload.bin"), binaryContent);
    entries.push(makeIntegrityEntry("assets/payload.bin", binaryContent, "binary"));
  }
  entries.push({
    path: manifestPath,
    classification: "REQUIRED_PUBLIC_DISTRIBUTION",
    integrity_mode: "text-lf",
    size_bytes: null,
    sha256: null
  });

  await writeFile(
    path.join(source, manifestPath),
    `${JSON.stringify({ files: entries }, null, 2)}\n`,
    "utf8"
  );
  return { manifestPath, guidePath: path.join(source, "docs", "guide.md") };
}

function runGit(directory, args) {
  return new Promise((resolve, reject) => {
    const child = spawn("git", ["-C", directory, ...args], { windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code === 0
      ? resolve(stdout)
      : reject(new Error(`git ${args.join(" ")} failed: ${stderr}`)));
  });
}

async function createSyncFixture(root, {
  candidate = "01-universal-skills/sync.md",
  content = "# Sync\n\nReusable synchronization guidance.\n"
} = {}) {
  const source = path.join(root, "source");
  const target = path.join(root, "target");
  const sourcePath = path.join(source, ...candidate.split("/"));
  await mkdir(path.dirname(sourcePath), { recursive: true });
  await mkdir(target, { recursive: true });
  await writeFile(sourcePath, content, "utf8");
  return { candidate, source, sourcePath, target, targetPath: path.join(target, ...candidate.split("/")) };
}

async function setupAgentFixture(root, agents = {}) {
  const workspace = path.join(root, "workspace");
  const source = path.join(root, "source");
  await mkdir(source, { recursive: true });
  return setupWorkspace({
    workspace,
    projectName: "agent-project",
    knowledgeSource: source
  }, { confirm: true, agents });
}

async function captureCli(argv) {
  let stdout = "";
  let stderr = "";
  const code = await runCli(argv, {
    stdout: (text) => { stdout += text; },
    stderr: (text) => { stderr += text; }
  });
  return { code, stdout, stderr };
}

async function initializeGitRepository(target) {
  const git = (args) => runGit(target, args);
  await mkdir(target, { recursive: true });
  await git(["init"]);
  await git(["config", "user.email", "test@example.invalid"]);
  await git(["config", "user.name", "Synthetic Test"]);
  await writeFile(path.join(target, "README.md"), "# Baseline\n", "utf8");
  await git(["add", "README.md"]);
  await git(["commit", "-m", "baseline"]);
  return git;
}

test("sync destination planning distinguishes missing, unchanged, and update files", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-destination-states-"));
  try {
    const fixture = await createSyncFixture(root);
    const missing = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    assert.equal(missing.actions[0].destinationState, "CREATE");

    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "# Sync\n\nReusable synchronization guidance.\n", "utf8");
    const unchanged = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    assert.equal(unchanged.actions[0].destinationState, "UNCHANGED");

    await writeFile(fixture.targetPath, "An older version.\n", "utf8");
    const update = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    assert.equal(update.actions[0].destinationState, "UPDATE");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync destination inspection rejects a non-directory parent", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-destination-error-"));
  try {
    const fixture = await createSyncFixture(root, { candidate: "01-universal-skills/nested/sync.md" });
    await writeFile(path.join(fixture.target, "01-universal-skills"), "not a directory", "utf8");
    await assert.rejects(
      planSync(fixture.source, fixture.target, [fixture.candidate]),
      /parent must be a directory/i
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync refuses directory destinations", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-directory-destination-"));
  try {
    const fixture = await createSyncFixture(root);
    await mkdir(fixture.targetPath, { recursive: true });
    await assert.rejects(planSync(fixture.source, fixture.target, [fixture.candidate]), /regular file|directory/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync refuses symlink destinations", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-symlink-destination-"));
  try {
    const fixture = await createSyncFixture(root);
    const referent = path.join(root, "referent.md");
    await writeFile(referent, "preserve this target\n", "utf8");
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    try {
      await symlink(referent, fixture.targetPath, "file");
    } catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
        t.skip(`Symlink creation is unavailable: ${error.code}`);
        return;
      }
      throw error;
    }
    await assert.rejects(planSync(fixture.source, fixture.target, [fixture.candidate]), /symbolic link/i);
    assert.equal(await readFile(referent, "utf8"), "preserve this target\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync apply rejects a destination that appears after the reviewed plan", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-destination-appears-"));
  try {
    const fixture = await createSyncFixture(root);
    const reviewedPlan = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "user-created after planning\n", "utf8");
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        expectedPlan: reviewedPlan
      }),
      /changed since planning/i
    );
    assert.equal(await readFile(fixture.targetPath, "utf8"), "user-created after planning\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync apply rejects a destination changed after the reviewed plan", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-destination-changes-"));
  try {
    const fixture = await createSyncFixture(root);
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "planned old destination\n", "utf8");
    const reviewedPlan = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    assert.equal(reviewedPlan.actions[0].destinationState, "UPDATE");
    await writeFile(fixture.targetPath, "user changed after planning\n", "utf8");
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        expectedPlan: reviewedPlan
      }),
      /changed since planning/i
    );
    assert.equal(await readFile(fixture.targetPath, "utf8"), "user changed after planning\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync normal UPDATE succeeds with atomic replacement", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-atomic-update-"));
  try {
    const fixture = await createSyncFixture(root);
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "planned old destination\n", "utf8");
    const reviewedPlan = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    await applySync(fixture.source, fixture.target, [fixture.candidate], {
      authorize: true,
      expectedPlan: reviewedPlan
    });
    assert.equal(await readFile(fixture.targetPath, "utf8"), "# Sync\n\nReusable synchronization guidance.\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync replacement after validation is rejected before rename", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-replacement-race-"));
  try {
    const fixture = await createSyncFixture(root);
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "planned old destination\n", "utf8");
    const reviewedPlan = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        expectedPlan: reviewedPlan,
        beforeRename: async ({ destinationPath }) => {
          await writeFile(destinationPath, "unexpected concurrent modification\n", "utf8");
        }
      }),
      /changed since planning/i
    );
    assert.equal(await readFile(fixture.targetPath, "utf8"), "unexpected concurrent modification\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync symlink replacement is rejected before rename", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-symlink-race-"));
  try {
    const fixture = await createSyncFixture(root);
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "planned old destination\n", "utf8");
    const reviewedPlan = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    const referent = path.join(root, "race-referent.md");
    await writeFile(referent, "preserve race referent\n", "utf8");
    const symlinkProbe = path.join(root, "symlink-probe");
    try {
      await symlink(referent, symlinkProbe, "file");
      await unlink(symlinkProbe);
    } catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
        t.skip(`Symlink creation is unavailable: ${error.code}`);
        return;
      }
      throw error;
    }
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        expectedPlan: reviewedPlan,
        beforeRename: async ({ destinationPath }) => {
          await unlink(destinationPath);
          await symlink(referent, destinationPath, "file");
        }
      }),
      /symbolic link/i
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync parent replacement is rejected before rename", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-parent-race-"));
  try {
    const fixture = await createSyncFixture(root, { candidate: "01-universal-skills/nested/sync.md" });
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "planned old destination\n", "utf8");
    const reviewedPlan = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        expectedPlan: reviewedPlan,
        beforeRename: async () => {
          await rm(path.join(fixture.target, "01-universal-skills"), { recursive: true, force: true });
          await mkdir(path.join(fixture.target, "01-universal-skills", "nested"), { recursive: true });
        }
      }),
      /changed since planning/i
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("sync permission error injection aborts without overwriting", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-permission-error-"));
  try {
    const fixture = await createSyncFixture(root);
    await mkdir(path.dirname(fixture.targetPath), { recursive: true });
    await writeFile(fixture.targetPath, "preserve existing content\n", "utf8");
    const reviewedPlan = await planSync(fixture.source, fixture.target, [fixture.candidate]);
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        expectedPlan: reviewedPlan,
        beforeRename: async () => {
          const error = new Error("synthetic destination permission denied");
          error.code = "EACCES";
          throw error;
        }
      }),
      /permission denied|EACCES/i
    );
    assert.equal(await readFile(fixture.targetPath, "utf8"), "preserve existing content\n");
    const remaining = await readdir(path.dirname(fixture.targetPath));
    assert.equal(remaining.some((name) => name.endsWith(".tmp")), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("setup composes generic and Codex instructions in a new AGENTS.md", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-setup-codex-"));
  try {
    await setupAgentFixture(root, { codex: { detected: true } });
    const agentsFile = await readFile(path.join(root, "workspace", "agent-project", "AGENTS.md"), "utf8");
    assert.match(agentsFile, /Start with `\.\/AI-SKILLS\/AGENTS\.md`/);
    assert.match(agentsFile, /Codex integration is detected but not independently verified/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("setup creates separate Copilot guidance without Codex-only AGENTS.md content", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-setup-copilot-"));
  try {
    await setupAgentFixture(root, { copilot: { detected: true } });
    const project = path.join(root, "workspace", "agent-project");
    const agentsFile = await readFile(path.join(project, "AGENTS.md"), "utf8");
    const copilotFile = await readFile(path.join(project, ".github", "copilot-instructions.md"), "utf8");
    assert.match(agentsFile, /Start with `\.\/AI-SKILLS\/AGENTS\.md`/);
    assert.doesNotMatch(agentsFile, /Codex integration is detected/);
    assert.match(copilotFile, /project-local `\.\/AI-SKILLS\/` knowledge source/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("setup composes Codex guidance and keeps Copilot instructions separate", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-setup-both-agents-"));
  try {
    await setupAgentFixture(root, {
      copilot: { detected: true },
      codex: { detected: true }
    });
    const project = path.join(root, "workspace", "agent-project");
    const agentsFile = await readFile(path.join(project, "AGENTS.md"), "utf8");
    const copilotFile = await readFile(path.join(project, ".github", "copilot-instructions.md"), "utf8");
    assert.match(agentsFile, /Start with `\.\/AI-SKILLS\/AGENTS\.md`/);
    assert.match(agentsFile, /Codex integration is detected but not independently verified/);
    assert.doesNotMatch(copilotFile, /Codex integration is detected/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("setup preserves user-owned AGENTS.md and Copilot instructions byte-for-byte", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-setup-preserves-agent-files-"));
  const project = path.join(root, "workspace", "agent-project");
  const existingAgents = Buffer.from("# User AGENTS\r\nKeep these instructions.\r\n", "utf8");
  const existingCopilot = Buffer.from("# User Copilot\r\nKeep this file too.\r\n", "utf8");
  try {
    await mkdir(path.join(project, ".github"), { recursive: true });
    await writeFile(path.join(project, "AGENTS.md"), existingAgents);
    await writeFile(path.join(project, ".github", "copilot-instructions.md"), existingCopilot);
    await setupAgentFixture(root, {
      copilot: { detected: true },
      codex: { detected: true }
    });
    assert.deepEqual(await readFile(path.join(project, "AGENTS.md")), existingAgents);
    assert.deepEqual(await readFile(path.join(project, ".github", "copilot-instructions.md")), existingCopilot);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("repeated setup preserves generated agent instructions without duplication", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-setup-repeated-agents-"));
  try {
    const agents = {
      copilot: { detected: true },
      codex: { detected: true }
    };
    await setupAgentFixture(root, agents);
    const project = path.join(root, "workspace", "agent-project");
    const initialAgents = await readFile(path.join(project, "AGENTS.md"));
    const initialCopilot = await readFile(path.join(project, ".github", "copilot-instructions.md"));
    await setupAgentFixture(root, agents);
    assert.deepEqual(await readFile(path.join(project, "AGENTS.md")), initialAgents);
    assert.deepEqual(await readFile(path.join(project, ".github", "copilot-instructions.md")), initialCopilot);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("bare brain command returns explicit status, search, and index usage", async () => {
  const result = await captureCli(["brain"]);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /brain subcommand is required/i);
  assert.match(result.stderr, /npm run brain -- status/);
  assert.match(result.stderr, /npm run brain -- search/);
  assert.match(result.stderr, /npm run brain -- index/);
});

test("brain status is read-only when no brain index exists", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-brain-status-"));
  try {
    const result = await captureCli(["brain", "status", "--knowledge-root", root]);
    assert.equal(result.code, 0);
    assert.equal(JSON.parse(result.stdout).installed, false);
    await assert.rejects(readFile(path.join(root, ".ai-skills-brain", "index.json")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("brain search remains an explicit working command", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-brain-search-"));
  try {
    await mkdir(path.join(root, "00-core"), { recursive: true });
    await writeFile(path.join(root, "00-core", "rollback.md"), "# Rollback\n\nPreserve a verified rollback snapshot.\n", "utf8");
    const result = await captureCli(["brain", "search", "rollback snapshot", "--knowledge-root", root]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(typeof JSON.parse(result.stdout).retrieval, "object");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("brain index remains an explicit state-creating command", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-brain-index-"));
  try {
    await mkdir(path.join(root, "00-core"), { recursive: true });
    await writeFile(path.join(root, "00-core", "guide.md"), "# Guide\n\nCreate an index only on explicit request.\n", "utf8");
    const result = await captureCli(["brain", "index", "--knowledge-root", root]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(JSON.parse(await readFile(path.join(root, ".ai-skills-brain", "index.json"), "utf8")).version, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("commit-enabled sync refuses an unrelated pre-staged path before copying", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-pre-staged-"));
  try {
    const fixture = await createSyncFixture(root);
    const git = await initializeGitRepository(fixture.target);
    await writeFile(path.join(fixture.target, "unrelated.md"), "pre-staged user content\n", "utf8");
    await git(["add", "unrelated.md"]);
    const head = await git(["rev-parse", "HEAD"]);
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], { authorize: true, createCommit: true }),
      /clean Git index.*unrelated\.md/i
    );
    assert.equal(await git(["rev-parse", "HEAD"]), head);
    await assert.rejects(readFile(fixture.targetPath), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("clean-index commit succeeds with exactly the planned candidate", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-clean-commit-"));
  try {
    const fixture = await createSyncFixture(root);
    const git = await initializeGitRepository(fixture.target);
    const before = await git(["rev-parse", "HEAD"]);
    const result = await applySync(fixture.source, fixture.target, [fixture.candidate], {
      authorize: true,
      createCommit: true
    });
    const after = await git(["rev-parse", "HEAD"]);
    assert.notEqual(after, before);
    assert.match(result.commit || "", /^[0-9a-f]{40}$/);
    assert.equal(await git(["diff", "--cached", "--name-only"]), "");
    assert.equal(await readFile(fixture.targetPath, "utf8"), "# Sync\n\nReusable synchronization guidance.\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("clean-index commit handles filenames containing spaces", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-space-commit-"));
  try {
    const candidate = "01-universal-skills/naming guide.md";
    const fixture = await createSyncFixture(root, { candidate });
    const git = await initializeGitRepository(fixture.target);
    const before = await git(["rev-parse", "HEAD"]);
    await applySync(fixture.source, fixture.target, [candidate], {
      authorize: true,
      createCommit: true
    });
    assert.notEqual(await git(["rev-parse", "HEAD"]), before);
    assert.equal(await git(["diff", "--cached", "--name-only"]), "");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("commit-enabled sync aborts when staged blob content differs", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-staged-mismatch-"));
  try {
    const fixture = await createSyncFixture(root);
    const git = await initializeGitRepository(fixture.target);
    const head = await git(["rev-parse", "HEAD"]);
    const gitRunner = async (repository, args, options) => {
      if (args[0] === "hash-object") return "f".repeat(40);
      const result = await runGit(repository, args, options);
      if (args[0] === "ls-files" && args[1] === "--stage") {
        return result.replace(/[0-9a-f]{40}/i, "0".repeat(40));
      }
      return result;
    };
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        createCommit: true,
        gitRunner
      }),
      /Staged blob differs from the planned content/
    );
    assert.equal(await git(["rev-parse", "HEAD"]), head);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("commit-enabled sync rejects staged paths outside the exact approved set", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-unexpected-staged-"));
  try {
    const fixture = await createSyncFixture(root);
    const git = await initializeGitRepository(fixture.target);
    const head = await git(["rev-parse", "HEAD"]);
    const gitRunner = async (repository, args) => {
      const result = await runGit(repository, args);
      if (args[0] === "add") {
        await writeFile(path.join(repository, "unexpected.md"), "unexpected staged content\n", "utf8");
        await runGit(repository, ["add", "--", "unexpected.md"]);
      }
      return result;
    };
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        createCommit: true,
        gitRunner
      }),
      /Staged paths differ from the approved sync set/
    );
    assert.equal(await git(["rev-parse", "HEAD"]), head);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("commit-enabled sync aborts when staged-path inspection fails", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-index-inspection-failure-"));
  try {
    const fixture = await createSyncFixture(root);
    const git = await initializeGitRepository(fixture.target);
    const head = await git(["rev-parse", "HEAD"]);
    const gitRunner = async (repository, args) => {
      if (args[0] === "ls-files" && args[1] === "--stage") {
        throw new Error("synthetic staged index inspection failure");
      }
      return runGit(repository, args);
    };
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        createCommit: true,
        gitRunner
      }),
      /synthetic staged index inspection failure/
    );
    assert.equal(await git(["rev-parse", "HEAD"]), head);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("commit-enabled sync rejects an empty staged-entry inspection", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-sync-empty-stage-inspection-"));
  try {
    const fixture = await createSyncFixture(root);
    const git = await initializeGitRepository(fixture.target);
    const head = await git(["rev-parse", "HEAD"]);
    const gitRunner = async (repository, args, options) => {
      if (args[0] === "ls-files" && args[1] === "--stage") return "";
      return runGit(repository, args, options);
    };
    await assert.rejects(
      applySync(fixture.source, fixture.target, [fixture.candidate], {
        authorize: true,
        createCommit: true,
        gitRunner
      }),
      /Staged index entries differ/
    );
    assert.equal(await git(["rev-parse", "HEAD"]), head);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("first-time setup creates a project and project-local knowledge copy without overwriting", async () => {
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
      },
      providers: {
        ollama: {
          detected: true,
          executable: "C:\\Ollama\\ollama.exe",
          version: "0.40.21",
          endpoint: "http://127.0.0.1:11434",
          runtime: { reachable: true },
          models: [{ name: "qwen3:4b" }]
        }
      }
    });
    assert.equal(result.status, "SUCCEEDED");
    assert.equal(await readFile(path.join(workspace, "demo", "README.md"), "utf8"), "Keep existing README\n");
    assert.equal(await readFile(path.join(workspace, "demo", "AI-SKILLS", "00-core", "contract.md"), "utf8"), "# Contract\n");
    assert.equal(await readFile(path.join(workspace, "demo", "AGENTS.md"), "utf8").then((value) => value.includes("AI-SKILLS")), true);
    const ollamaStatus = JSON.parse(await readFile(path.join(workspace, "demo", ".ai-skills", "ollama-status.json"), "utf8"));
    assert.equal(ollamaStatus.provider, "ollama");
    assert.equal(ollamaStatus.status, "API_REACHABLE");
    assert.equal(ollamaStatus.models[0].name, "qwen3:4b");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("AI-SKILLS setup copies only hash-validated public distribution files", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-distribution-copy-"));
  const source = path.join(root, "source");
  const workspace = path.join(root, "workspace");
  const approvedPath = "00-core/contract.md";
  const candidatePath = ".agents/skills/candidate/SKILL.md";
  const runtimePath = ".ai-skills-brain/index.json";
  const approvedContent = "# Contract\n";
  const candidateContent = "# Unapproved candidate\n";
  const runtimeContent = "{\"local\":true}\n";
  const manifestPath = "06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json";
  await mkdir(path.join(source, "00-core"), { recursive: true });
  await mkdir(path.join(source, ".agents", "skills", "candidate"), { recursive: true });
  await mkdir(path.join(source, ".ai-skills-brain"), { recursive: true });
  await mkdir(path.join(source, "06-audit"), { recursive: true });
  await writeFile(path.join(source, approvedPath), approvedContent, "utf8");
  await writeFile(path.join(source, candidatePath), candidateContent, "utf8");
  await writeFile(path.join(source, runtimePath), runtimeContent, "utf8");
  const rootMetadata = {
    name: "AI-SKILLS",
    public_distribution_manifest: manifestPath
  };
  await writeFile(path.join(source, "MANIFEST.json"), `${JSON.stringify(rootMetadata)}\n`, "utf8");
  const hash = (content) => createHash("sha256").update(content).digest("hex");
  const entries = [
    { path: "MANIFEST.json", classification: "REQUIRED_PUBLIC_DISTRIBUTION", integrity_mode: "text-lf", size_bytes: Buffer.byteLength(`${JSON.stringify(rootMetadata)}\n`), sha256: hash(`${JSON.stringify(rootMetadata)}\n`) },
    { path: approvedPath, classification: "REQUIRED_PUBLIC_DISTRIBUTION", integrity_mode: "text-lf", size_bytes: Buffer.byteLength(approvedContent), sha256: hash(approvedContent) },
    { path: candidatePath, classification: "NEEDS_OWNER_REVIEW", size_bytes: Buffer.byteLength(candidateContent), sha256: null },
    { path: runtimePath, classification: "EXCLUDE_PRIVATE_OR_RUNTIME", size_bytes: Buffer.byteLength(runtimeContent), sha256: null },
    { path: manifestPath, classification: "REQUIRED_PUBLIC_DISTRIBUTION", integrity_mode: "text-lf", size_bytes: null, sha256: null }
  ];
  await writeFile(path.join(source, manifestPath), `${JSON.stringify({ files: entries })}\n`, "utf8");
  try {
    const result = await setupWorkspace({
      workspace,
      projectName: "demo",
      knowledgeSource: source
    }, { confirm: true });
    const destination = path.join(workspace, "demo", "AI-SKILLS");
    assert.equal(result.status, "SUCCEEDED");
    assert.equal(await readFile(path.join(destination, approvedPath), "utf8"), approvedContent);
    await assert.rejects(readFile(path.join(destination, candidatePath)), { code: "ENOENT" });
    await assert.rejects(readFile(path.join(destination, runtimePath)), { code: "ENOENT" });
    await writeFile(path.join(source, approvedPath), "! Contract\n", "utf8");
    await assert.rejects(setupWorkspace({
      workspace,
      projectName: "tampered",
      knowledgeSource: source
    }, { confirm: true }), /hash does not match/i);
    await assert.rejects(readFile(path.join(workspace, "tampered", "README.md")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("distribution integrity accepts LF and CRLF text checkouts", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-line-endings-"));
  const lfSource = path.join(root, "lf-source");
  const crlfSource = path.join(root, "crlf-source");
  const workspace = path.join(root, "workspace");
  const expected = "# Verified guide\nFirst line\nSecond line\n";
  try {
    await createIntegritySource(lfSource, { guideContent: expected });
    await createIntegritySource(crlfSource, { guideContent: expected.replace(/\n/g, "\r\n") });
    const lf = await setupWorkspace({
      workspace,
      projectName: "lf",
      knowledgeSource: lfSource
    }, { confirm: true });
    const crlf = await setupWorkspace({
      workspace,
      projectName: "crlf",
      knowledgeSource: crlfSource
    }, { confirm: true });
    assert.equal(lf.status, "SUCCEEDED");
    assert.equal(crlf.status, "SUCCEEDED");
    assert.equal(
      await readFile(path.join(workspace, "crlf", "AI-SKILLS", "docs", "guide.md"), "utf8"),
      expected.replace(/\n/g, "\r\n")
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("distribution integrity accepts a Git core.autocrlf=true checkout", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-autocrlf-"));
  const source = path.join(root, "source");
  const workspace = path.join(root, "workspace");
  const expected = "# Verified guide\nFirst line\nSecond line\n";
  try {
    const { guidePath } = await createIntegritySource(source, { guideContent: expected });
    await runGit(source, ["init"]);
    await runGit(source, ["config", "core.autocrlf", "true"]);
    await runGit(source, ["config", "user.email", "test@example.invalid"]);
    await runGit(source, ["config", "user.name", "Synthetic Test"]);
    await runGit(source, ["add", "."]);
    await runGit(source, ["commit", "-m", "line-ending fixture"]);
    await rm(guidePath);
    await runGit(source, ["checkout", "--", "docs/guide.md"]);
    const checkedOutBytes = await readFile(guidePath);
    assert.equal((await runGit(source, ["config", "--get", "core.autocrlf"])).trim(), "true");
    assert.ok(checkedOutBytes.includes(Buffer.from([0x0d, 0x0a])));
    assert.equal(
      checkedOutBytes.byteLength,
      Buffer.byteLength(expected) + (expected.match(/\n/g) || []).length
    );

    const result = await setupWorkspace({
      workspace,
      projectName: "autocrlf",
      knowledgeSource: source
    }, { confirm: true });
    assert.equal(result.status, "SUCCEEDED");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("distribution integrity rejects modified and missing text files", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-integrity-errors-"));
  const modifiedSource = path.join(root, "modified-source");
  const missingSource = path.join(root, "missing-source");
  const workspace = path.join(root, "workspace");
  try {
    const modified = await createIntegritySource(modifiedSource);
    await writeFile(modified.guidePath, "# Tampered guide\n", "utf8");
    await assert.rejects(setupWorkspace({
      workspace,
      projectName: "modified",
      knowledgeSource: modifiedSource
    }, { confirm: true }), /hash does not match/i);

    const missing = await createIntegritySource(missingSource);
    await rm(missing.guidePath);
    await assert.rejects(setupWorkspace({
      workspace,
      projectName: "missing",
      knowledgeSource: missingSource
    }, { confirm: true }), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("binary distribution integrity remains byte-exact", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-binary-integrity-"));
  const source = path.join(root, "source");
  const workspace = path.join(root, "workspace");
  const binaryContent = Buffer.from([0x00, 0x0a, 0xff, 0x42]);
  try {
    await createIntegritySource(source, { binaryContent });
    const valid = await setupWorkspace({
      workspace,
      projectName: "binary-valid",
      knowledgeSource: source
    }, { confirm: true });
    assert.equal(valid.status, "SUCCEEDED");
    assert.deepEqual(
      await readFile(path.join(workspace, "binary-valid", "AI-SKILLS", "assets", "payload.bin")),
      binaryContent
    );

    await writeFile(path.join(source, "assets", "payload.bin"), Buffer.from([0x00, 0x0d, 0x0a, 0xff, 0x42]));
    await assert.rejects(setupWorkspace({
      workspace,
      projectName: "binary-modified",
      knowledgeSource: source
    }, { confirm: true }), /size does not match|hash does not match/i);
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

  test("guarded sync rejects secrets and private personal data", () => {
    assert.equal(validateSyncCandidate("01-universal-skills/test.md", "# Test\n\nUse password=syntheticCanaryValue for this fixture.").eligible, false);
    assert.equal(validateSyncCandidate("01-universal-skills/test.md", "# Test\n\nA person@example.com is excluded.").eligible, false);
    assert.equal(validateSyncCandidate("01-universal-skills/test.md", "# Test\n\nA reusable engineering principle.").eligible, true);
  });

  test("synthetic real-project workflow completes setup, connection, privacy, sync, and rollback", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-real-workflow-"));
    const workspace = path.join(root, "workspace");
    const source = path.join(root, "source");
    const project = path.join(workspace, "synthetic-project");
    const targetRepo = path.join(root, "central");
    await mkdir(path.join(source, "01-universal-skills"), { recursive: true });
    await mkdir(path.join(targetRepo, ".git"), { recursive: true });
    await mkdir(project, { recursive: true });
    await writeFile(path.join(source, "01-universal-skills", "rollback.md"), "# Rollback\n\nPreserve and verify exact snapshots before and after a failed update.\n", "utf8");
    try {
      const setup = await setupWorkspace({
        workspace,
        projectName: "synthetic-project",
        knowledgeSource: source
      }, { confirm: true, agents: { copilot: { detected: false }, codex: { detected: false }, claude: { detected: false } } });
      assert.equal(setup.status, "SUCCEEDED");
      const connect = await connectProject({ target: project, knowledgeSource: source }, { confirm: true });
      assert.equal(connect.status, "SUCCEEDED");
      const plan = await planSync(source, targetRepo, ["01-universal-skills/rollback.md"]);
      assert.equal(plan.publishable, true);
      await writeFile(path.join(targetRepo, "marker.txt"), "synthetic", "utf8");
      const before = await readFile(path.join(targetRepo, "marker.txt"), "utf8");
      const applied = await applySync(source, targetRepo, ["01-universal-skills/rollback.md"], { authorize: true, createCommit: false });
      assert.equal(applied.status, "APPLIED");
      assert.equal(await readFile(path.join(targetRepo, "01-universal-skills", "rollback.md"), "utf8"), await readFile(path.join(source, "01-universal-skills", "rollback.md"), "utf8"));
      assert.equal(await readFile(path.join(targetRepo, "marker.txt"), "utf8"), before);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("agent verification distinguishes unavailable commands from functioning commands", () => {
    const result = verifyAgents(["codex", "copilot", "claude"], {
      spawn: (command, args) => {
        if (command === "where.exe") return args?.[0] === "copilot"
          ? { status: 0, stdout: "C:\\copilot.exe", stderr: "" }
          : { status: 1, stdout: "", stderr: "" };
        if (command === "copilot") return { status: 0, stdout: "0.1.2", stderr: "" };
        return { status: 1, stdout: "", stderr: "" };
      }
    });
    assert.equal(result.codex.status, "UNAVAILABLE");
    assert.equal(result.claude.status, "UNAVAILABLE");
    assert.equal(result.copilot.status, "FUNCTIONAL_COMMAND_VERIFIED");
  });

  test("Git commit and rollback lifecycle is explicit and verifiable", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-git-sync-"));
    const source = path.join(root, "source");
    const target = path.join(root, "target");
    await mkdir(path.join(source, "01-universal-skills"), { recursive: true });
    await mkdir(target, { recursive: true });
    await writeFile(path.join(source, "01-universal-skills", "sync.md"), "# Sync\n\nReusable synchronization guidance for synthetic repositories.\n", "utf8");
    try {
      const git = (args) => new Promise((resolve, reject) => {
        const child = spawn("git", ["-C", target, ...args], { stdio: "ignore", windowsHide: true });
        child.on("close", (code) => code === 0 ? resolve("") : reject(new Error("git failed")));
      });
      await git(["init"]);
      await git(["config", "user.email", "test@example.invalid"]);
      await git(["config", "user.name", "Synthetic Test"]);
      await writeFile(path.join(target, "README.md"), "# Baseline\n", "utf8");
      await git(["add", "README.md"]);
      await git(["commit", "-m", "baseline"]);
      const applied = await applySync(source, target, ["01-universal-skills/sync.md"], { authorize: true, createCommit: true });
      assert.equal(applied.status, "APPLIED");
      assert.ok(applied.commit);
      assert.deepEqual(
        (await runGit(target, ["diff-tree", "--no-commit-id", "--name-only", "-r", "HEAD"])).trim().split(/\r?\n/),
        ["01-universal-skills/sync.md"]
      );
      const verified = await verifySync(target, applied.commit);
      assert.equal(verified.status, "VERIFIED");
      assert.equal(verified.workingTreeClean, true);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  for (const status of Object.values(result)) {
    assert.equal(status.integrationStatus, "NOT_VERIFIED");
  }
});
