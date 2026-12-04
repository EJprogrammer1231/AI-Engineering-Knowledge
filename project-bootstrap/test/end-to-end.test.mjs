import test from "node:test";
import assert from "node:assert/strict";
import { syncBuiltinESMExports } from "node:module";
import { spawnSync } from "node:child_process";
import fsPromises from "node:fs/promises";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyBootstrap } from "../src/apply-bootstrap.mjs";
import { planBootstrap } from "../src/plan-bootstrap.mjs";
import { createGitTestOptions, createTestFixture } from "./git-test-env.mjs";

const cliPath = fileURLToPath(new URL("../src/cli.mjs", import.meta.url));
const outputNames = ["README.md", "AGENTS.md", ".gitignore"];

async function fixture(t, prefix = "ai-skills-bootstrap-e2e-") {
  return createTestFixture(t, prefix);
}

function run(args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: path.dirname(cliPath),
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 2 * 1024 * 1024
  });
}

function git(args, cwd, options) {
  return spawnSync("git", args, { ...options, cwd, encoding: "utf8", shell: false, windowsHide: true });
}

async function makeProject(directory, kind) {
  if (kind === "javascript") {
    await mkdir(path.join(directory, "src"));
    await writeFile(path.join(directory, "src", "index.js"), "export {};\n");
  } else if (kind === "typescript") {
    await writeFile(path.join(directory, "tsconfig.json"), "{}\n");
    await mkdir(path.join(directory, "src"));
    await writeFile(path.join(directory, "src", "index.ts"), "export {};\n");
  } else if (kind === "react-vite") {
    await writeFile(path.join(directory, "package.json"), JSON.stringify({ dependencies: { react: "^19", vite: "^7" } }));
    await writeFile(path.join(directory, "vite.config.js"), "export default {};\n");
  } else if (kind === "node-express") {
    await writeFile(path.join(directory, "package.json"), JSON.stringify({ dependencies: { express: "^5" } }));
    await mkdir(path.join(directory, "src"));
    await writeFile(path.join(directory, "src", "server.js"), "export {};\n");
  } else if (kind === "mern") {
    await writeFile(path.join(directory, "package.json"), JSON.stringify({ dependencies: { react: "^19", express: "^5", mongoose: "^8" } }));
    await mkdir(path.join(directory, "src"));
    await writeFile(path.join(directory, "src", "server.js"), "export {};\n");
  } else if (kind === "ambiguous") {
    await writeFile(path.join(directory, "package.json"), JSON.stringify({ dependencies: { react: "^19" } }));
  } else if (kind !== "unknown") {
    throw new Error(`Unsupported test fixture kind: ${kind}`);
  }
}

async function planToArtifact(t, target, label = "review") {
  const planned = run(["plan", "--target", target, "--format", "json"]);
  assert.equal(planned.status, 0, planned.stderr);
  assert.equal(planned.stderr, "");
  const artifact = JSON.parse(planned.stdout);
  const reviewDirectory = await fixture(t, "ai-skills-bootstrap-e2e-review-");
  const artifactPath = path.join(reviewDirectory, `${label}.json`);
  await writeFile(artifactPath, planned.stdout, "utf8");
  return { artifact, artifactPath, planned };
}

const workflowCases = [
  ["JavaScript", "javascript", "javascript", []],
  ["TypeScript", "typescript", "typescript", []],
  ["React and Vite", "react-vite", "react-vite", []],
  ["Node and Express", "node-express", "node-express", []],
  ["MERN", "mern", "mern", []],
  ["unknown", "unknown", "unknown", ["--generic"]],
  ["ambiguous", "ambiguous", "ambiguous", ["--resolve", "generic", "--confirm-resolution"]]
];

for (const [label, fixtureKind, expectedDetection, resolutionArgs] of workflowCases) {
  test(`complete plan, review, apply, and validate workflow for ${label}`, async (t) => {
    const target = await fixture(t);
    await makeProject(target, fixtureKind);

    const { artifact, artifactPath } = await planToArtifact(t, target, fixtureKind);
    assert.equal(artifact.review.detection.projectType, expectedDetection);
    assert.equal(artifact.review.status, fixtureKind === "unknown" || fixtureKind === "ambiguous" ? "REVIEW_REQUIRED" : "READY");
    assert.deepEqual(artifact.review.plannedFiles.map((item) => item.action), ["CREATE", "CREATE", "CREATE"]);
    assert.deepEqual((await readdir(target)).filter((name) => outputNames.includes(name)), []);

    const applied = run(["apply", "--target", target, "--plan-file", artifactPath, "--confirm", ...resolutionArgs, "--format", "json"]);
    assert.equal(applied.status, 0, applied.stderr);
    const applyResult = JSON.parse(applied.stdout);
    assert.equal(applyResult.status, "SUCCEEDED");
    assert.deepEqual(applyResult.outputs.map((item) => item.status), ["CREATED", "CREATED", "CREATED"]);
    assert.equal(applyResult.projectType, fixtureKind === "unknown" || fixtureKind === "ambiguous" ? "generic" : fixtureKind);

    for (const name of outputNames) {
      const content = await readFile(path.join(target, name), "utf8");
      assert.ok(content.length > 0, `${name} should be rendered`);
      assert.doesNotMatch(content, /\{\{[A-Z_]+\}\}/, `${name} should have no unresolved template fields`);
    }
    assert.match(await readFile(path.join(target, "README.md"), "utf8"), new RegExp(path.basename(target)));

    const validation = run(["validate", "--target", target, "--format", "json"]);
    assert.equal(validation.status, 0, validation.stderr);
    const validationResult = JSON.parse(validation.stdout);
    assert.ok(["VALID", "VALID_WITH_WARNINGS"].includes(validationResult.status));
    assert.deepEqual(validationResult.errors, []);
    assert.deepEqual(validationResult.files.map((item) => item.status), ["OK", "OK", "OK"]);
    assert.ok(validationResult.unsupportedChecks.some((item) => item.includes("Application-specific correctness")));
  });
}

test("populated target preserves existing bytes and repeated apply makes no changes", async (t) => {
  const target = await fixture(t, "ai skills bootstrap e2e populated ");
  await makeProject(target, "javascript");
  const existingBytes = Buffer.from([0, 65, 66, 255, 10]);
  await writeFile(path.join(target, "README.md"), existingBytes);
  await writeFile(path.join(target, "AGENTS.md"), "keep agent rules\r\n", "utf8");
  await writeFile(path.join(target, ".gitignore"), "keep ignore rules\r\n", "utf8");
  const originalAgents = await readFile(path.join(target, "AGENTS.md"));
  const originalIgnore = await readFile(path.join(target, ".gitignore"));
  const first = await planToArtifact(t, target, "populated");
  assert.deepEqual(first.artifact.review.plannedFiles.map((item) => item.action), ["SKIP_EXISTING", "SKIP_EXISTING", "SKIP_EXISTING"]);
  const firstApply = run(["apply", "--target", target, "--plan-file", first.artifactPath, "--confirm", "--format", "json"]);
  assert.equal(firstApply.status, 0, firstApply.stderr);
  assert.equal(JSON.parse(firstApply.stdout).status, "NO_CHANGES");
  assert.deepEqual(await readFile(path.join(target, "README.md")), existingBytes);
  assert.deepEqual(await readFile(path.join(target, "AGENTS.md")), originalAgents);
  assert.deepEqual(await readFile(path.join(target, ".gitignore")), originalIgnore);

  const second = await planToArtifact(t, target, "repeat");
  assert.ok(second.artifact.review.plannedFiles.every((item) => item.action === "SKIP_EXISTING"));
  const secondApply = run(["apply", "--target", target, "--plan-file", second.artifactPath, "--confirm", "--format", "json"]);
  assert.equal(secondApply.status, 0, secondApply.stderr);
  assert.equal(JSON.parse(secondApply.stdout).status, "NO_CHANGES");
  assert.deepEqual(await readFile(path.join(target, "README.md")), existingBytes);
  assert.deepEqual(await readFile(path.join(target, "AGENTS.md")), originalAgents);
  assert.deepEqual(await readFile(path.join(target, ".gitignore")), originalIgnore);
});

test("rejects wrong-target, malformed, unsupported, altered, and stale review artifacts", async (t) => {
  const target = await fixture(t);
  const other = await fixture(t);
  await makeProject(target, "javascript");
  await makeProject(other, "javascript");
  const { artifact, artifactPath } = await planToArtifact(t, target, "source");
  const reviewDir = path.dirname(artifactPath);
  const attempt = (planFile, applyTarget = target) => run(["apply", "--target", applyTarget, "--plan-file", planFile, "--confirm", "--format", "json"]);

  const wrongTarget = attempt(artifactPath, other);
  assert.equal(wrongTarget.status, 2);
  assert.match(JSON.parse(wrongTarget.stdout).error, /does not match/);

  const malformed = path.join(reviewDir, "malformed.json");
  await writeFile(malformed, "{ definitely not JSON");
  assert.equal(attempt(malformed).status, 2);

  const unsupported = path.join(reviewDir, "unsupported.json");
  await writeFile(unsupported, JSON.stringify({ ...artifact, version: 999 }));
  assert.equal(attempt(unsupported).status, 2);

  const altered = structuredClone(artifact);
  altered.review.projectName = "changed-after-review";
  const alteredPath = path.join(reviewDir, "altered.json");
  await writeFile(alteredPath, JSON.stringify(altered));
  const alteredResult = attempt(alteredPath);
  assert.equal(alteredResult.status, 2);
  assert.match(JSON.parse(alteredResult.stdout).error, /differs from the reviewed plan/);

  const stalePath = path.join(reviewDir, "stale.json");
  await writeFile(stalePath, JSON.stringify(artifact));
  await writeFile(path.join(target, "README.md"), "appeared after review\n");
  const staleResult = attempt(stalePath);
  assert.equal(staleResult.status, 2);
  assert.match(JSON.parse(staleResult.stdout).error, /differs from the reviewed plan/);
  assert.equal(await readFile(path.join(target, "README.md"), "utf8"), "appeared after review\n");
  assert.ok(!(await readdir(target)).includes("AGENTS.md"));
});

test("normal, parent, and bare repository boundaries are respected; explicit init creates no commit or remote", async (t) => {
  const temp = await fixture(t, "ai skills bootstrap e2e git ");
  const gitOptions = await createGitTestOptions(temp);
  const version = git(["--version"], temp, gitOptions);
  if (version.error || version.status !== 0) {
    t.skip("Git executable unavailable; isolated Git boundary integration could not run.");
    return;
  }

  const repository = path.join(temp, "normal repo");
  await mkdir(repository);
  const initialized = git(["init", repository], temp, gitOptions);
  assert.equal(initialized.status, 0, initialized.stderr);
  const rootPlan = JSON.parse(run(["plan", "--target", repository, "--format", "json"]).stdout);
  assert.equal(rootPlan.review.git.status, "target-repository-root");
  const rootInit = run(["init-git", "--target", repository, "--confirm", "--format", "json"]);
  assert.equal(rootInit.status, 2);

  const child = path.join(repository, "child");
  await mkdir(child);
  const childPlan = JSON.parse(run(["plan", "--target", child, "--format", "json"]).stdout);
  assert.equal(childPlan.review.git.status, "parent-repository");
  assert.equal(run(["init-git", "--target", child, "--confirm", "--format", "json"]).status, 2);
  await assert.rejects(() => readFile(path.join(child, ".git", "config")), { code: "ENOENT" });

  const bare = path.join(temp, "bare repo");
  const bareInit = git(["init", "--bare", bare], temp, gitOptions);
  assert.equal(bareInit.status, 0, bareInit.stderr);
  const bareResult = run(["init-git", "--target", bare, "--confirm", "--format", "json"]);
  assert.equal(bareResult.status, 2);
  assert.match(JSON.parse(bareResult.stdout).errors.join(" "), /bare Git repository/i);
  await assert.rejects(() => readFile(path.join(bare, ".git")), { code: "ENOENT" });

  const selected = path.join(temp, "selected clean target");
  await mkdir(selected);
  const selectedInit = run(["init-git", "--target", selected, "--confirm", "--format", "json"]);
  assert.equal(selectedInit.status, 0, selectedInit.stderr);
  assert.equal(JSON.parse(selectedInit.stdout).status, "SUCCEEDED");
  const config = await readFile(path.join(selected, ".git", "config"), "utf8");
  assert.doesNotMatch(config, /^\[remote /m);
  assert.doesNotMatch(config, /^\[branch /m);
  const refs = git(["-C", selected, "show-ref"], temp, gitOptions);
  assert.notEqual(refs.status, 0);
  assert.deepEqual((await readdir(selected)).sort(), [".git"]);
});

test("hostile inherited Git location overrides cannot redirect temporary fixture commands", async (t) => {
  const temp = await fixture(t, "ai skills hostile git env ");
  const intended = path.join(temp, "intended repository");
  const escape = path.join(temp, "hostile repository");
  await mkdir(intended);
  await mkdir(escape);
  const hostileEnvironment = {
    ...process.env,
    GIT_DIR: path.join(escape, ".git"),
    GIT_WORK_TREE: escape,
    GIT_COMMON_DIR: path.join(escape, ".git"),
    GIT_INDEX_FILE: path.join(escape, "index")
  };
  const gitOptions = await createGitTestOptions(temp, hostileEnvironment);
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE"]) {
    assert.equal(Object.hasOwn(gitOptions.env, name), false, `${name} must not be inherited`);
  }
  assert.equal(gitOptions.shell, false);

  const initialized = git(["init", intended], temp, gitOptions);
  assert.equal(initialized.status, 0, initialized.stderr);
  assert.equal((await readdir(intended)).includes(".git"), true);
  assert.deepEqual(await readdir(escape), []);
});

test("partial application reports exact outcomes and leaves created files in place", async (t) => {
  const target = await fixture(t);
  await makeProject(target, "javascript");
  const reviewedPlan = await planBootstrap(target);
  const originalWriteFile = fsPromises.writeFile;
  fsPromises.writeFile = async (filePath, ...args) => {
    if (path.basename(String(filePath)) === "AGENTS.md") {
      const error = new Error("simulated isolated create failure");
      error.code = "EACCES";
      throw error;
    }
    return originalWriteFile(filePath, ...args);
  };
  syncBuiltinESMExports();
  try {
    const result = await applyBootstrap({ targetPath: target, reviewedPlan, confirmation: true });
    assert.equal(result.status, "PARTIAL");
    assert.deepEqual(result.outputs.map((item) => item.status), ["CREATED", "FAILED", "CREATED"]);
    assert.deepEqual((await readdir(target)).filter((name) => outputNames.includes(name)).sort(), [".gitignore", "README.md"]);
  } finally {
    fsPromises.writeFile = originalWriteFile;
    syncBuiltinESMExports();
  }
});

test("validate reports missing and unsafe required outputs; unsafe target paths are rejected", async (t) => {
  const target = await fixture(t);
  const missing = run(["validate", "--target", target, "--format", "json"]);
  assert.equal(missing.status, 1);
  assert.equal(JSON.parse(missing.stdout).errors.length, 3);

  await mkdir(path.join(target, "README.md"));
  await writeFile(path.join(target, "AGENTS.md"), "agents\n");
  await writeFile(path.join(target, ".gitignore"), "ignore\n");
  const unsafeFile = run(["validate", "--target", target, "--format", "json"]);
  assert.equal(unsafeFile.status, 1);
  assert.equal(JSON.parse(unsafeFile.stdout).files[0].status, "ERROR");

  const root = path.parse(target).root;
  const traversal = `${root}safe${path.sep}..${path.sep}unsafe`;
  for (const unsafeTarget of ["relative-target", String.raw`\\server\share\project`, traversal]) {
    const result = run(["plan", "--target", unsafeTarget, "--format", "json"]);
    assert.equal(result.status, 2, unsafeTarget);
  }
  if (path.sep === "\\") {
    assert.equal(run(["plan", "--target", "C:relative-target", "--format", "json"]).status, 2);
  }
});

test("plan artifacts redact script command text and credential-like values", async (t) => {
  const target = await fixture(t);
  await writeFile(path.join(target, "package.json"), JSON.stringify({
    dependencies: { express: "^5" },
    scripts: { start: "node src/server.js --token=do-not-print-this-test-secret" }
  }));
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "src", "server.js"), "export {};\n");
  const { planned, artifact } = await planToArtifact(t, target, "redaction");
  assert.equal(artifact.review.detection.projectType, "node-express");
  assert.match(planned.stdout, /command text redacted/);
  assert.doesNotMatch(planned.stdout, /do-not-print-this-test-secret|src\/server\.js --token/);
});
