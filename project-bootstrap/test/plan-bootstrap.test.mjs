import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { planBootstrap } from "../src/plan-bootstrap.mjs";
import { detectProjectType } from "../src/detect-project.mjs";
import { createTestFixture } from "./git-test-env.mjs";

async function fixture(t) {
  return createTestFixture(t, "ai-skills-bootstrap-plan-");
}

async function createGitMarker(directory) {
  const gitDirectory = path.join(directory, ".git");
  await mkdir(gitDirectory, { recursive: true });
  await writeFile(path.join(gitDirectory, "HEAD"), "ref: refs/heads/main\n", "utf8");
}

async function snapshotTree(directory) {
  const snapshot = [];
  async function walk(current, relative = "") {
    const entries = await readdir(current, { withFileTypes: true });
    entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
    for (const entry of entries) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        snapshot.push([name, "directory"]);
        await walk(fullPath, name);
      } else if (entry.isFile()) {
        snapshot.push([name, "file", (await readFile(fullPath)).toString("base64")]);
      } else if (entry.isSymbolicLink()) {
        snapshot.push([name, "symlink"]);
      } else {
        snapshot.push([name, "other"]);
      }
    }
  }
  await walk(directory);
  return snapshot;
}

const outputNames = ["README.md", "AGENTS.md", ".gitignore"];
const actionsByName = (plan) => Object.fromEntries(plan.plannedFiles.map(({ path: name, action }) => [name, action]));

test("plans CREATE actions for an existing empty directory without creating files", async (t) => {
  const directory = await fixture(t);
  const plan = await planBootstrap(directory);
  assert.equal(plan.status, "REVIEW_REQUIRED");
  assert.equal(plan.detection.projectType, "unknown");
  assert.deepEqual(plan.plannedFiles.map((item) => item.path), outputNames);
  assert.deepEqual(actionsByName(plan), { "README.md": "CREATE", "AGENTS.md": "CREATE", ".gitignore": "CREATE" });
  assert.deepEqual(await readdir(directory), []);
});

test("plans for a populated project and preserves detector results", async (t) => {
  const directory = await fixture(t);
  await mkdir(path.join(directory, "src"));
  await writeFile(path.join(directory, "src", "index.js"), "export {};\n", "utf8");
  const expectedDetection = await detectProjectType(directory);
  const plan = await planBootstrap(directory);
  assert.equal(plan.projectName, path.basename(directory));
  assert.deepEqual(plan.detection, expectedDetection);
  assert.equal(plan.detection.projectType, "javascript");
  assert.equal(plan.status, "READY");
  assert.deepEqual(Object.keys(actionsByName(plan)), outputNames);
});

test("marks existing README.md as SKIP_EXISTING and preserves its contents", async (t) => {
  const directory = await fixture(t);
  const readme = path.join(directory, "README.md");
  await writeFile(readme, "user-owned notes\n", "utf8");
  const plan = await planBootstrap(directory);
  assert.equal(actionsByName(plan)["README.md"], "SKIP_EXISTING");
  assert.equal(await readFile(readme, "utf8"), "user-owned notes\n");
});

test("marks existing AGENTS.md and .gitignore as SKIP_EXISTING", async (t) => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, "AGENTS.md"), "keep instructions\n", "utf8");
  await writeFile(path.join(directory, ".gitignore"), "keep ignores\n", "utf8");
  const plan = await planBootstrap(directory);
  assert.equal(actionsByName(plan)["AGENTS.md"], "SKIP_EXISTING");
  assert.equal(actionsByName(plan)[".gitignore"], "SKIP_EXISTING");
  assert.equal(await readFile(path.join(directory, "AGENTS.md"), "utf8"), "keep instructions\n");
  assert.equal(await readFile(path.join(directory, ".gitignore"), "utf8"), "keep ignores\n");
});

test("reports when the target is already its own Git repository root", async (t) => {
  const directory = await fixture(t);
  await createGitMarker(directory);
  const plan = await planBootstrap(directory);
  assert.equal(plan.git.status, "target-repository-root");
  assert.equal(plan.git.root, directory);
  assert.equal(plan.git.markerType, "directory");
});

test("distinguishes a target whose immediate parent is a Git repository", async (t) => {
  const parent = await fixture(t);
  await createGitMarker(parent);
  const target = path.join(parent, "new-project");
  await mkdir(target);
  const plan = await planBootstrap(target);
  assert.equal(plan.git.status, "parent-repository");
  assert.equal(plan.git.root, parent);
});

test("detects a nested target within a higher ancestor repository", async (t) => {
  const repository = await fixture(t);
  await createGitMarker(repository);
  const target = path.join(repository, "workspace", "apps", "demo");
  await mkdir(target, { recursive: true });
  const plan = await planBootstrap(target);
  assert.equal(plan.git.status, "nested-in-repository");
  assert.equal(plan.git.root, repository);
});

test("reports a nested Git repository and its enclosing repository boundary", async (t) => {
  const outerRepository = await fixture(t);
  await createGitMarker(outerRepository);
  const target = path.join(outerRepository, "nested-repository");
  await mkdir(target);
  await createGitMarker(target);
  const plan = await planBootstrap(target);
  assert.equal(plan.git.status, "target-repository-root");
  assert.deepEqual(plan.git.enclosingRoots, [outerRepository]);
});

test("blocks a missing target and never creates it", async (t) => {
  const parent = await fixture(t);
  const target = path.join(parent, "missing", "project");
  const plan = await planBootstrap(target);
  assert.equal(plan.status, "BLOCKED");
  assert.match(plan.blockingErrors.join(" "), /will not create it/);
  assert.ok(plan.plannedFiles.every((item) => item.action === "BLOCKED"));
  await assert.rejects(() => readdir(target), { code: "ENOENT" });
});

test("rejects filesystem roots without inspecting or planning inside them", async () => {
  const root = path.parse(path.resolve(path.sep)).root;
  const plan = await planBootstrap(root);
  assert.equal(plan.status, "BLOCKED");
  assert.match(plan.blockingErrors.join(" "), /Filesystem roots/);
  assert.ok(plan.plannedFiles.every((item) => item.action === "BLOCKED"));
});

test("rejects unsafe target paths", async (t) => {
  const directory = await fixture(t);
  const traversal = await planBootstrap(`${directory}${path.sep}..${path.sep}outside`);
  assert.equal(traversal.status, "BLOCKED");
  assert.match(traversal.blockingErrors.join(" "), /parent traversal/);
  const unc = await planBootstrap(String.raw`\\server\share\project`);
  assert.equal(unc.status, "BLOCKED");
  assert.match(unc.blockingErrors.join(" "), /UNC/);
});

test("blocks a symlinked target path", async (t) => {
  const directory = await fixture(t);
  const realTarget = path.join(directory, "real-target");
  const alias = path.join(directory, "target-alias");
  await mkdir(realTarget);
  try {
    await symlink(realTarget, alias, "dir");
  } catch (error) {
    if (["EACCES", "EINVAL", "ENOTSUP", "EOPNOTSUPP", "EPERM"].includes(error.code)) {
      t.skip(`Symlink creation is unavailable on this platform or for this user (${error.code}).`);
      return;
    }
    throw error;
  }
  const plan = await planBootstrap(alias);
  assert.equal(plan.status, "BLOCKED");
  assert.match(plan.blockingErrors.join(" "), /Symlinked target path component/);
});

test("preserves ambiguous detector status and evidence for review", async (t) => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, "package.json"), JSON.stringify({ dependencies: { react: "^19" } }), "utf8");
  const plan = await planBootstrap(directory);
  assert.equal(plan.detection.projectType, "ambiguous");
  assert.equal(plan.detection.confidence, "low");
  assert.ok(plan.detection.evidence.some((item) => item.includes("react")));
  assert.ok(plan.detection.warnings.length > 0);
  assert.equal(plan.status, "REVIEW_REQUIRED");
});

test("produces identical plans for identical target state", async (t) => {
  const directory = await fixture(t);
  await mkdir(path.join(directory, "src"));
  await writeFile(path.join(directory, "src", "app.ts"), "", "utf8");
  assert.deepEqual(await planBootstrap(directory), await planBootstrap(directory));
});

test("planning does not mutate the target tree", async (t) => {
  const directory = await fixture(t);
  await mkdir(path.join(directory, "src"));
  await writeFile(path.join(directory, "src", "app.js"), "user source\n", "utf8");
  const before = await snapshotTree(directory);
  await planBootstrap(directory);
  assert.deepEqual(await snapshotTree(directory), before);
});

test("does not initialize Git automatically", async (t) => {
  const directory = await fixture(t);
  const plan = await planBootstrap(directory);
  assert.equal(plan.git.status, "outside-repository");
  assert.ok(plan.warnings.some((warning) => warning.includes("no Git initialization is planned")));
  await assert.rejects(() => readdir(path.join(directory, ".git")), { code: "ENOENT" });
});

test("blocks unsafe output paths instead of replacing them", async (t) => {
  const directory = await fixture(t);
  await mkdir(path.join(directory, "README.md"));
  const plan = await planBootstrap(directory);
  assert.equal(actionsByName(plan)["README.md"], "BLOCKED");
  assert.equal(plan.status, "BLOCKED");
});

test("requires an explicit target path", async () => {
  const plan = await planBootstrap("");
  assert.equal(plan.status, "BLOCKED");
  assert.match(plan.blockingErrors.join(" "), /explicit/);
});
