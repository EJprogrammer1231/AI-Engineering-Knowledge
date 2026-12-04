import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import fsPromises from "node:fs/promises";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCli } from "../src/cli.mjs";
import { createTestFixture } from "./git-test-env.mjs";

const cliPath = fileURLToPath(new URL("../src/cli.mjs", import.meta.url));

async function fixture(t, name = "ai-skills-bootstrap-cli-") {
  return createTestFixture(t, name);
}

function run(args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: path.dirname(cliPath),
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 2 * 1024 * 1024
  });
}

async function snapshot(directory) {
  const output = [];
  async function walk(current, relative = "") {
    const entries = await readdir(current, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        output.push([name, "directory"]);
        await walk(fullPath, name);
      } else output.push([name, (await readFile(fullPath)).toString("base64")]);
    }
  }
  await walk(directory);
  return output;
}

test("rejects missing, duplicate, malformed, unknown, unsupported, and positional options", async (t) => {
  const target = await fixture(t);
  const cases = [
    ["plan"],
    ["plan", "--target", target, "--target", target],
    ["plan", "--target"],
    ["plan", "--target", target, "--unknown"],
    ["plan", "--target", target, "--format", "xml"],
    ["plan", "--target", target, "unexpected"]
  ];
  for (const args of cases) {
    const result = run(args);
    assert.equal(result.status, 2, args.join(" "));
    assert.match(result.stderr, /option|target|argument|supported/i);
  }
});

test("rejects relative, UNC, traversal, and drive-relative targets", async (t) => {
  const directory = await fixture(t);
  const root = path.parse(directory).root;
  const traversal = `${root}safe${path.sep}..${path.sep}target`;
  const targets = ["relative-target", String.raw`\\server\share\project`, traversal];
  if (path.sep === "\\") targets.push("C:relative-target");
  for (const target of targets) {
    const result = run(["plan", "--target", target]);
    assert.equal(result.status, 2, target);
    assert.match(result.stderr, /absolute|UNC|traversal|Drive-relative/i);
  }
});

test("plan supports absolute paths containing spaces, emits pure JSON, and does not write", async (t) => {
  const target = await fixture(t, "ai skills cli plan ");
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "src", "index.js"), "export {};\n", "utf8");
  const before = await snapshot(target);
  const result = run(["plan", "--target", target, "--format", "json"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  const artifact = JSON.parse(result.stdout);
  assert.equal(artifact.format, "ai-skills-project-bootstrap-review");
  assert.equal(artifact.version, 1);
  assert.equal(artifact.targetPath, target);
  assert.equal(artifact.review.detection.projectType, "javascript");
  assert.deepEqual(await snapshot(target), before);
});

test("plan redacts arbitrary package-script text in its JSON review artifact", async (t) => {
  const target = await fixture(t, "ai skills secret-evidence ");
  const secretLike = "literal-credential-value-never-print";
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "package.json"), JSON.stringify({
    dependencies: { express: "^5" },
    scripts: { start: `node src/server.js --token=${secretLike}` }
  }), "utf8");
  await writeFile(path.join(target, "src", "server.js"), "", "utf8");
  const result = run(["plan", "--target", target, "--format=json"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  const artifact = JSON.parse(result.stdout);
  assert.equal(artifact.review.detection.projectType, "node-express");
  assert.ok(artifact.review.detection.evidence.some((item) => item.includes("command text redacted")));
  assert.ok(!result.stdout.includes(secretLike));
  assert.ok(!result.stdout.includes("src/server.js --token"));
});

test("JSON-mode diagnostics remain valid JSON and never echo malformed package contents", async (t) => {
  const target = await fixture(t);
  const secretLike = "credential-looking-json-content";
  await writeFile(path.join(target, "package.json"), `not-json-${secretLike}`, "utf8");
  const result = run(["plan", "--target", target, "--format=json", "--unknown"]);
  assert.equal(result.status, 2);
  assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).error, "Unknown option.");
  assert.ok(!result.stdout.includes(secretLike));
});

test("apply requires both a reviewed artifact and explicit confirmation", async (t) => {
  const target = await fixture(t);
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "src", "index.js"), "export {};\n", "utf8");
  const noArtifact = run(["apply", "--target", target, "--confirm"]);
  assert.equal(noArtifact.status, 2);
  const plan = run(["plan", "--target", target, "--format", "json"]);
  const reviewPath = path.join(await fixture(t), "review.json");
  await writeFile(reviewPath, plan.stdout, "utf8");
  const noConfirmation = run(["apply", "--target", target, "--plan-file", reviewPath]);
  assert.equal(noConfirmation.status, 2);
  assert.deepEqual((await readdir(target)).sort(), ["src"]);
});

test("apply checks artifact version and target identity", async (t) => {
  const target = await fixture(t);
  const other = await fixture(t);
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "src", "index.js"), "export {};\n", "utf8");
  const planned = JSON.parse(run(["plan", "--target", target, "--format", "json"]).stdout);
  const reviewPath = path.join(await fixture(t), "review.json");
  await writeFile(reviewPath, JSON.stringify({ ...planned, version: 999 }), "utf8");
  assert.equal(run(["apply", "--target", target, "--plan-file", reviewPath, "--confirm"]).status, 2);
  await writeFile(reviewPath, JSON.stringify(planned), "utf8");
  const mismatch = run(["apply", "--target", other, "--plan-file", reviewPath, "--confirm"]);
  assert.equal(mismatch.status, 2);
  assert.deepEqual(await readdir(target), ["src"]);
  assert.deepEqual(await readdir(other), []);
});

test("apply refuses changed target state and preserves existing files", async (t) => {
  const target = await fixture(t);
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "src", "index.js"), "export {};\n", "utf8");
  const planned = run(["plan", "--target", target, "--format", "json"]);
  const reviewPath = path.join(await fixture(t), "review.json");
  await writeFile(reviewPath, planned.stdout, "utf8");
  const original = Buffer.from([0, 65, 66, 255]);
  await writeFile(path.join(target, "README.md"), original);
  const result = run(["apply", "--target", target, "--plan-file", reviewPath, "--confirm"]);
  assert.equal(result.status, 2);
  assert.deepEqual(await readFile(path.join(target, "README.md")), original);
  assert.ok(!(await readdir(target)).includes("AGENTS.md"));
});

test("CLI apply reports partial outcomes and returns exit code 4", async (t) => {
  const target = await fixture(t);
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "src", "index.js"), "export {};\n", "utf8");
  const planned = run(["plan", "--target", target, "--format", "json"]);
  assert.equal(planned.status, 0, planned.stderr);
  const reviewDirectory = await fixture(t, "ai-skills-bootstrap-cli-partial-review-");
  const reviewPath = path.join(reviewDirectory, "review.json");
  await writeFile(reviewPath, planned.stdout, "utf8");

  const originalWriteFile = fsPromises.writeFile;
  fsPromises.writeFile = async (filePath, ...args) => {
    if (path.basename(String(filePath)) === "AGENTS.md") {
      const error = new Error("simulated isolated CLI write failure");
      error.code = "EACCES";
      throw error;
    }
    return originalWriteFile(filePath, ...args);
  };
  syncBuiltinESMExports();
  let stdout = "";
  let stderr = "";
  try {
    const exitCode = await runCli([
      "apply", "--target", target, "--plan-file", reviewPath, "--confirm", "--format", "json"
    ], {
      stdout: (text) => { stdout += text; },
      stderr: (text) => { stderr += text; }
    });
    assert.equal(exitCode, 4);
    assert.equal(stderr, "");
    const report = JSON.parse(stdout);
    assert.equal(report.status, "PARTIAL");
    assert.deepEqual(report.outputs.map((item) => item.status), ["CREATED", "FAILED", "CREATED"]);
    assert.match(report.blockingErrors.join(" "), /AGENTS\.md/);
    assert.deepEqual((await readdir(target)).filter((name) => ["README.md", "AGENTS.md", ".gitignore"].includes(name)).sort(), [".gitignore", "README.md"]);
  } finally {
    fsPromises.writeFile = originalWriteFile;
    syncBuiltinESMExports();
  }
});

test("apply requires explicit unknown and ambiguous type decisions", async (t) => {
  const reviewDirectory = await fixture(t);
  const unknown = await fixture(t);
  const unknownPlan = JSON.parse(run(["plan", "--target", unknown, "--format", "json"]).stdout);
  const unknownFile = path.join(reviewDirectory, "unknown.json");
  await writeFile(unknownFile, JSON.stringify(unknownPlan), "utf8");
  assert.equal(run(["apply", "--target", unknown, "--plan-file", unknownFile, "--confirm"]).status, 2);
  assert.equal(run(["apply", "--target", unknown, "--plan-file", unknownFile, "--confirm", "--generic"]).status, 0);

  const ambiguous = await fixture(t);
  await writeFile(path.join(ambiguous, "package.json"), JSON.stringify({ dependencies: { react: "^19" } }), "utf8");
  const ambiguousPlan = JSON.parse(run(["plan", "--target", ambiguous, "--format", "json"]).stdout);
  const ambiguousFile = path.join(reviewDirectory, "ambiguous.json");
  await writeFile(ambiguousFile, JSON.stringify(ambiguousPlan), "utf8");
  assert.equal(run(["apply", "--target", ambiguous, "--plan-file", ambiguousFile, "--confirm", "--generic"]).status, 2);
  assert.equal(run(["apply", "--target", ambiguous, "--plan-file", ambiguousFile, "--confirm", "--resolve", "react-vite"]).status, 2);
  assert.equal(run(["apply", "--target", ambiguous, "--plan-file", ambiguousFile, "--confirm", "--resolve", "generic", "--confirm-resolution"]).status, 0);
});

test("apply preserves existing bytes, reports per-file outputs, and never runs project scripts", async (t) => {
  const target = await fixture(t);
  await mkdir(path.join(target, "src"));
  await writeFile(path.join(target, "src", "index.js"), "export {};\n", "utf8");
  const marker = path.join(target, "script-ran.txt");
  await writeFile(path.join(target, "package.json"), JSON.stringify({ scripts: {
    postinstall: `node -e "require('fs').writeFileSync('${marker.replaceAll("\\", "\\\\")}', 'bad')"`
  } }), "utf8");
  const existing = Buffer.from([0, 1, 255]);
  await writeFile(path.join(target, "README.md"), existing);
  const artifact = run(["plan", "--target", target, "--format", "json"]);
  const reviewPath = path.join(await fixture(t), "apply.json");
  await writeFile(reviewPath, artifact.stdout, "utf8");
  const result = run(["apply", "--target", target, "--plan-file", reviewPath, "--confirm", "--format", "json"]);
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.deepEqual(output.outputs.map((item) => item.status), ["SKIPPED", "CREATED", "CREATED"]);
  assert.deepEqual(await readFile(path.join(target, "README.md")), existing);
  await assert.rejects(() => readFile(marker), { code: "ENOENT" });
});

test("validate reports failures with a distinct validation exit code", async (t) => {
  const target = await fixture(t);
  const result = run(["validate", "--target", target, "--format", "json"]);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "INVALID");
  assert.equal(report.errors.length, 3);
  assert.ok(report.unsupportedChecks.length >= 3);
});

test("init-git requires explicit confirmation and initializes only the selected temporary target", async (t) => {
  const parent = await fixture(t, "ai skills cli git parent ");
  const target = path.join(parent, "selected project");
  await mkdir(target);
  const noConfirm = run(["init-git", "--target", target]);
  assert.equal(noConfirm.status, 2);
  assert.ok(!(await readdir(target)).includes(".git"));
  const result = run(["init-git", "--target", target, "--confirm", "--format", "json"]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.targetPath, target);
  assert.equal(report.status, "SUCCEEDED");
  assert.ok((await readdir(target)).includes(".git"));
  assert.ok(!(await readdir(parent)).includes(".git"));
  const config = await readFile(path.join(target, ".git", "config"), "utf8");
  assert.doesNotMatch(config, /^\[remote /m);
});
