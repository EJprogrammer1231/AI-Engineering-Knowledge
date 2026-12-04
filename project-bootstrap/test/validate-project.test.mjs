import test from "node:test";
import assert from "node:assert/strict";
import { chmod, lstat, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { validateProject } from "../src/validate-project.mjs";
import { createTestFixture } from "./git-test-env.mjs";

async function fixture(t) {
  return createTestFixture(t, "ai-skills-bootstrap-validate-");
}

async function createRequiredFiles(directory) {
  await writeFile(path.join(directory, "README.md"), "# Project\n", "utf8");
  await writeFile(path.join(directory, "AGENTS.md"), "# Instructions\n", "utf8");
  await writeFile(path.join(directory, ".gitignore"), ".env\n", "utf8");
}

async function snapshot(directory) {
  const output = [];
  for (const name of (await readdir(directory)).sort()) {
    const filePath = path.join(directory, name);
    const info = await lstat(filePath);
    output.push([name, info.isFile() ? await readFile(filePath, "base64") : info.isSymbolicLink() ? "symlink" : "other"]);
  }
  return output;
}

test("validates the required regular, readable files without modifying the target", async (t) => {
  const directory = await fixture(t);
  await createRequiredFiles(directory);
  const before = await snapshot(directory);
  const result = await validateProject(directory);
  assert.equal(result.status, "VALID_WITH_WARNINGS");
  assert.deepEqual(result.files.map((item) => item.path), ["README.md", "AGENTS.md", ".gitignore"]);
  assert.ok(result.files.every((item) => item.status === "OK"));
  assert.ok(result.warnings.length > 0);
  assert.ok(result.unsupportedChecks.some((item) => item.includes("Application-specific")));
  assert.deepEqual(await snapshot(directory), before);
});

test("reports missing required files as validation errors", async (t) => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, "README.md"), "# Existing\n", "utf8");
  const result = await validateProject(directory);
  assert.equal(result.status, "INVALID");
  assert.equal(result.errors.length, 2);
  assert.ok(result.errors.some((item) => item.startsWith("AGENTS.md:")));
  assert.ok(result.errors.some((item) => item.startsWith(".gitignore:")));
});

test("rejects missing, relative, traversing, UNC, and filesystem-root targets", async () => {
  const missing = await validateProject(path.resolve("missing-ai-skills-project"));
  assert.equal(missing.status, "INVALID");
  assert.match(missing.errors[0], /does not exist/);
  assert.equal((await validateProject("relative-target")).status, "INVALID");
  assert.equal((await validateProject(path.resolve("safe", "..", "target"))).status, "INVALID");
  assert.equal((await validateProject(String.raw`\\server\share\project`)).status, "INVALID");
  assert.equal((await validateProject(path.parse(path.resolve(path.sep)).root)).status, "INVALID");
});

test("treats a directory at a required-file path as unsafe", async (t) => {
  const directory = await fixture(t);
  await createRequiredFiles(directory);
  await rm(path.join(directory, "README.md"));
  await mkdir(path.join(directory, "README.md"));
  const result = await validateProject(directory);
  assert.ok(result.errors.some((item) => item.includes("not a regular file")));
});

test("rejects a symlink at a required-file path when symlinks are available", async (t) => {
  const directory = await fixture(t);
  await createRequiredFiles(directory);
  await rm(path.join(directory, "README.md"));
  await writeFile(path.join(directory, "notes.txt"), "outside target\n", "utf8");
  try {
    await symlink(path.join(directory, "notes.txt"), path.join(directory, "README.md"), "file");
  } catch (error) {
    if (["EACCES", "EINVAL", "ENOTSUP", "EOPNOTSUPP", "EPERM"].includes(error.code)) {
      t.skip(`Symlink creation is unavailable (${error.code}).`);
      return;
    }
    throw error;
  }
  const result = await validateProject(directory);
  assert.ok(result.errors.some((item) => item.includes("must not be a symlink")));
});

test("reports unreadable required files where filesystem permissions enforce it", async (t) => {
  const directory = await fixture(t);
  await createRequiredFiles(directory);
  const readme = path.join(directory, "README.md");
  try { await chmod(readme, 0); }
  catch (error) {
    if (["EPERM", "ENOTSUP", "EOPNOTSUPP"].includes(error.code)) {
      t.skip(`Permission restriction is unavailable (${error.code}).`);
      return;
    }
    throw error;
  }
  try {
    const result = await validateProject(directory);
    if (result.files.find((item) => item.path === "README.md")?.status === "OK") {
      t.skip("The current account can still read a mode-000 file on this filesystem.");
    } else {
      assert.ok(result.errors.some((item) => item.startsWith("README.md:")));
    }
  } finally {
    await chmod(readme, 0o600).catch(() => {});
  }
});
