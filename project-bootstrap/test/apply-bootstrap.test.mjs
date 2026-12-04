import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fsPromises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyBootstrap } from "../src/apply-bootstrap.mjs";
import { planBootstrap } from "../src/plan-bootstrap.mjs";
import { resolveTemplates } from "../src/resolve-templates.mjs";
import { createTestFixture } from "./git-test-env.mjs";

const outputNames = ["README.md", "AGENTS.md", ".gitignore"];

async function fixture(t) {
  return createTestFixture(t, "ai-skills-bootstrap-apply-");
}

async function javascriptProject(t, scripts = undefined) {
  const directory = await fixture(t);
  await mkdir(path.join(directory, "src"));
  await writeFile(path.join(directory, "src", "index.js"), "export {};\n", "utf8");
  if (scripts) {
    await writeFile(path.join(directory, "package.json"), JSON.stringify({ scripts }), "utf8");
  }
  return directory;
}

async function fileHash(filePath) {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

async function applyReviewed(targetPath, plan, extra = {}) {
  return applyBootstrap({ targetPath, reviewedPlan: plan, confirmation: true, ...extra });
}

test("requires explicit confirmation and performs no writes without it", async (t) => {
  const directory = await fixture(t);
  const plan = await planBootstrap(directory);
  const result = await applyBootstrap({ targetPath: directory, reviewedPlan: plan, confirmation: 1, genericMode: true });
  assert.equal(result.status, "BLOCKED");
  assert.match(result.blockingErrors.join(" "), /confirmation: true/);
  assert.deepEqual(await readdir(directory), []);
});

test("requires an explicit existing target and blocks a missing target without creating it", async (t) => {
  const parent = await fixture(t);
  const missing = path.join(parent, "missing");
  const reviewedPlan = await planBootstrap(missing);
  const result = await applyReviewed(missing, reviewedPlan, { genericMode: true });
  assert.equal(result.status, "BLOCKED");
  assert.ok(result.outputs.every((item) => item.status === "BLOCKED"));
  await assert.rejects(() => readdir(missing), { code: "ENOENT" });
  const noTarget = await applyBootstrap({ confirmation: true, reviewedPlan, genericMode: true });
  assert.equal(noTarget.status, "BLOCKED");
});

test("rejects unsafe target paths without modifying their resolved destination", async (t) => {
  const directory = await fixture(t);
  const unsafe = `${directory}${path.sep}..${path.sep}outside`;
  const reviewedPlan = await planBootstrap(unsafe);
  const result = await applyReviewed(unsafe, reviewedPlan, { genericMode: true });
  assert.equal(result.status, "BLOCKED");
  assert.ok(result.outputs.every((item) => item.status === "BLOCKED"));
});

test("creates exactly the three approved outputs after reviewing a known project", async (t) => {
  const directory = await javascriptProject(t);
  const before = new Set(await readdir(directory));
  const reviewedPlan = await planBootstrap(directory);
  const result = await applyReviewed(directory, reviewedPlan);
  assert.equal(result.status, "SUCCEEDED");
  assert.equal(result.projectType, "javascript");
  assert.deepEqual(result.outputs.map((item) => item.path), outputNames);
  assert.ok(result.outputs.every((item) => item.status === "CREATED"));
  const after = new Set(await readdir(directory));
  assert.deepEqual([...after].filter((name) => !before.has(name)).sort(), [...outputNames].sort());
  assert.ok((await readFile(path.join(directory, "README.md"), "utf8")).includes(path.basename(directory)));
  assert.ok(!(await readdir(directory)).includes(".git"));
});

test("requires explicit generic mode for an unknown target", async (t) => {
  const directory = await fixture(t);
  const reviewedPlan = await planBootstrap(directory);
  const rejected = await applyReviewed(directory, reviewedPlan);
  assert.equal(rejected.status, "BLOCKED");
  assert.ok((await readdir(directory)).length === 0);
  const accepted = await applyReviewed(directory, reviewedPlan, { genericMode: true });
  assert.equal(accepted.status, "SUCCEEDED");
  assert.equal(accepted.projectType, "generic");
});

test("requires explicit resolution for ambiguous detection", async (t) => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, "package.json"), JSON.stringify({ dependencies: { react: "^19" } }), "utf8");
  const reviewedPlan = await planBootstrap(directory);
  const rejected = await applyReviewed(directory, reviewedPlan, { genericMode: true });
  assert.equal(rejected.status, "BLOCKED");
  assert.ok((await readdir(directory)).includes("package.json"));
  assert.ok(!(await readdir(directory)).includes("README.md"));
  const accepted = await applyReviewed(directory, reviewedPlan, {
    resolutionConfirmed: true,
    resolvedProjectType: "react-vite"
  });
  assert.equal(accepted.status, "SUCCEEDED");
  assert.equal(accepted.projectType, "react-vite");
});

test("preserves all existing output files byte-for-byte and reports SKIPPED", async (t) => {
  const directory = await javascriptProject(t);
  const bytes = {
    "README.md": Buffer.from([0, 65, 66, 255]),
    "AGENTS.md": Buffer.from("user instructions\r\n", "utf8"),
    ".gitignore": Buffer.from("keep all existing rules\n", "utf8")
  };
  for (const name of outputNames) await writeFile(path.join(directory, name), bytes[name]);
  const before = Object.fromEntries(await Promise.all(outputNames.map(async (name) => [name, await fileHash(path.join(directory, name))])));
  const reviewedPlan = await planBootstrap(directory);
  const result = await applyReviewed(directory, reviewedPlan);
  const after = Object.fromEntries(await Promise.all(outputNames.map(async (name) => [name, await fileHash(path.join(directory, name))])));
  assert.equal(result.status, "NO_CHANGES");
  assert.ok(result.outputs.every((item) => item.status === "SKIPPED"));
  assert.deepEqual(after, before);
});

test("blocks a directory at an output path", async (t) => {
  const directory = await javascriptProject(t);
  await mkdir(path.join(directory, "README.md"));
  const reviewedPlan = await planBootstrap(directory);
  const result = await applyReviewed(directory, reviewedPlan);
  assert.equal(result.status, "BLOCKED");
  assert.ok(result.outputs.every((item) => item.status === "BLOCKED"));
  assert.ok((await readdir(directory)).includes("README.md"));
  assert.ok(!(await readdir(directory)).includes("AGENTS.md"));
});

test("blocks a symlink at an output path", async (t) => {
  const directory = await javascriptProject(t);
  const targetFile = path.join(directory, "user-owned.txt");
  await writeFile(targetFile, "preserve\n", "utf8");
  try {
    await symlink(targetFile, path.join(directory, "README.md"), "file");
  } catch (error) {
    if (["EACCES", "EINVAL", "ENOTSUP", "EOPNOTSUPP", "EPERM"].includes(error.code)) {
      t.skip(`Symlink creation is unavailable on this platform or for this user (${error.code}).`);
      return;
    }
    throw error;
  }
  const reviewedPlan = await planBootstrap(directory);
  const result = await applyReviewed(directory, reviewedPlan);
  assert.equal(result.status, "BLOCKED");
  assert.equal(await readFile(targetFile, "utf8"), "preserve\n");
});

test("requires a new review if output state changes after the reviewed plan", async (t) => {
  const directory = await javascriptProject(t);
  const reviewedPlan = await planBootstrap(directory);
  await writeFile(path.join(directory, "README.md"), "changed after review\n", "utf8");
  const result = await applyReviewed(directory, reviewedPlan);
  assert.equal(result.status, "BLOCKED");
  assert.match(result.blockingErrors.join(" "), /state changed since review/);
  assert.equal(await readFile(path.join(directory, "README.md"), "utf8"), "changed after review\n");
  assert.ok(!(await readdir(directory)).includes("AGENTS.md"));
});

test("repeated application skips the outputs created by the first run", async (t) => {
  const directory = await javascriptProject(t);
  const firstPlan = await planBootstrap(directory);
  const first = await applyReviewed(directory, firstPlan);
  assert.equal(first.status, "SUCCEEDED");
  const secondPlan = await planBootstrap(directory);
  const second = await applyReviewed(directory, secondPlan);
  assert.equal(second.status, "NO_CHANGES");
  assert.ok(second.outputs.every((item) => item.status === "SKIPPED"));
});

test("concurrent applications use exclusive creation and preserve all resulting bytes", async (t) => {
  const directory = await javascriptProject(t);
  const beforeNames = new Set(await readdir(directory));
  const reviewedPlan = await planBootstrap(directory);
  const expected = await resolveTemplates({
    projectName: reviewedPlan.projectName,
    detection: reviewedPlan.detection
  });
  const results = await Promise.all([
    applyReviewed(directory, reviewedPlan),
    applyReviewed(directory, reviewedPlan)
  ]);

  assert.ok(results.every((result) => ["SUCCEEDED", "NO_CHANGES"].includes(result.status)));
  for (const result of results) {
    assert.deepEqual(result.outputs.map((item) => item.path), outputNames);
    assert.deepEqual([...new Set(result.outputs.map((item) => item.path))], outputNames);
    assert.ok(result.outputs.every((item) => ["CREATED", "SKIPPED"].includes(item.status)));
  }

  for (const name of outputNames) {
    const outcomes = results.flatMap((result) => result.outputs.filter((item) => item.path === name));
    assert.equal(outcomes.length, 2, `${name} should have exactly one result per concurrent operation`);
    assert.equal(outcomes.filter((item) => item.status === "CREATED").length, 1, `${name} should be exclusively created once`);
    assert.equal(outcomes.filter((item) => item.status === "SKIPPED").length, 1, `${name} should be preserved by the other operation`);
    const content = await readFile(path.join(directory, name), "utf8");
    assert.ok(content.length > 0, `${name} must not be empty`);
    assert.equal(content, expected.files[name], `${name} must exactly match the resolved template`);
  }

  const afterNames = new Set(await readdir(directory));
  const addedNames = [...afterNames].filter((name) => !beforeNames.has(name)).sort();
  assert.deepEqual(addedNames, [...outputNames].sort(), "only the three approved output files should be created");
});

test("reports per-file partial failure without rolling back successful creations", async (t) => {
  const directory = await javascriptProject(t);
  const reviewedPlan = await planBootstrap(directory);
  const originalWriteFile = fsPromises.writeFile;
  fsPromises.writeFile = async (filePath, ...args) => {
    if (path.basename(String(filePath)) === "AGENTS.md") {
      const error = new Error("simulated isolated write failure");
      error.code = "EACCES";
      throw error;
    }
    return originalWriteFile(filePath, ...args);
  };
  syncBuiltinESMExports();
  let result;
  try {
    result = await applyReviewed(directory, reviewedPlan);
  } finally {
    fsPromises.writeFile = originalWriteFile;
    syncBuiltinESMExports();
  }
  assert.equal(result.status, "PARTIAL");
  assert.deepEqual(result.outputs.map((item) => item.status), ["CREATED", "FAILED", "CREATED"]);
  assert.ok((await readdir(directory)).includes("README.md"));
  assert.ok(!(await readdir(directory)).includes("AGENTS.md"));
  assert.ok((await readdir(directory)).includes(".gitignore"));
});

test("does not initialize Git or execute package scripts", async (t) => {
  const directory = await javascriptProject(t, {
    postinstall: "node -e \"require('fs').writeFileSync('script-ran.txt', 'bad')\""
  });
  const reviewedPlan = await planBootstrap(directory);
  const result = await applyReviewed(directory, reviewedPlan);
  assert.equal(result.status, "SUCCEEDED");
  const names = await readdir(directory);
  assert.ok(!names.includes(".git"));
  assert.ok(!names.includes("script-ran.txt"));
  assert.deepEqual(names.filter((name) => outputNames.includes(name)).sort(), [...outputNames].sort());
});
