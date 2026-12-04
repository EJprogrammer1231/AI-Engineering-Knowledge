import test from "node:test";
import assert from "node:assert/strict";
import { lstat, mkdir, readFile, readdir, realpath, rename, rmdir, symlink, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertOutsideRepository,
  assertSystemTempOutsideRepository,
  createGitTestOptions,
  createTestFixture,
  removeTestFixture
} from "./git-test-env.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function isLinkCreationDenied(error) {
  return ["EACCES", "EPERM", "ENOTSUP", "EOPNOTSUPP"].includes(error?.code);
}

async function removeDirectoryAlias(alias) {
  const entry = await lstat(alias);
  if (!entry.isSymbolicLink()) throw new Error("Refusing to remove a non-link alias fixture.");
  if (process.platform === "win32") await rmdir(alias);
  else await unlink(alias);
}

async function createAliasOrSkip(t, target, alias, type, label) {
  try {
    await symlink(target, alias, type);
    return true;
  } catch (error) {
    if (!isLinkCreationDenied(error)) throw error;
    t.skip(`${label} creation was denied by the platform: ${error.code}: ${error.message}`);
    return false;
  }
}

test("accepts an ordinary temporary directory and verifies its actual filesystem path", async (t) => {
  const directory = await createTestFixture(t, "ai-skills-path-safe-ordinary-");
  const actualPath = await realpath(directory);
  assert.equal(await assertOutsideRepository(directory), actualPath);
  const parent = await realpath(path.dirname(directory));
  await removeTestFixture(directory, actualPath, parent);
  await assert.rejects(lstat(directory), { code: "ENOENT" });
});

test("creates Git configuration only in a registered fixture", async (t) => {
  const directory = await createTestFixture(t, "ai-skills-path-safe-options-valid-");
  const options = await createGitTestOptions(directory, {});
  const settingsDirectory = path.join(directory, ".git-test-environment");
  const homeDirectory = path.join(settingsDirectory, "home");

  assert.equal(options.shell, false);
  assert.deepEqual(await readdir(directory), [".git-test-environment"]);
  assert.deepEqual((await readdir(settingsDirectory)).sort(), ["global-config", "home"]);
  assert.deepEqual(await readdir(homeDirectory), []);
  assert.equal(await readFile(path.join(settingsDirectory, "global-config"), "utf8"), "");
});

test("rejects an unregistered external fixture without creating configuration", async (t) => {
  const registeredParent = await createTestFixture(t, "ai-skills-path-safe-options-unregistered-");
  const unregistered = path.join(registeredParent, "unregistered");
  await mkdir(unregistered);

  await assert.rejects(createGitTestOptions(unregistered, {}), /Unable to establish/);
  await assert.rejects(lstat(path.join(unregistered, ".git-test-environment")), { code: "ENOENT" });
  assert.deepEqual(await readdir(unregistered), []);
});

test("fails closed when fixture identity resolution fails before any write", async (t) => {
  const directory = await createTestFixture(t, "ai-skills-path-safe-options-resolution-");
  const failingRealpath = async (candidatePath) => {
    if (path.resolve(candidatePath) === path.resolve(directory)) {
      const error = new Error("simulated fixture identity resolution failure");
      error.code = "EIO";
      throw error;
    }
    return realpath(candidatePath);
  };

  await assert.rejects(
    createGitTestOptions(directory, {}, { realpathImpl: failingRealpath }),
    /Unable to establish the canonical fixture path/
  );
  assert.deepEqual(await readdir(directory), []);
  await assert.rejects(lstat(path.join(directory, ".git-test-environment")), { code: "ENOENT" });
});

test("rejects a missing registered fixture without creating configuration", async (t) => {
  const directory = await createTestFixture(t, "ai-skills-path-safe-options-missing-");
  const expectedDirectory = await realpath(directory);
  const expectedParent = await realpath(path.dirname(directory));
  const savedDirectory = `${directory}-saved`;
  await rename(directory, savedDirectory);

  try {
    await assert.rejects(createGitTestOptions(directory, {}), /Unable to establish/);
    await assert.rejects(lstat(path.join(directory, ".git-test-environment")), { code: "ENOENT" });
  } finally {
    await rename(savedDirectory, directory);
  }
  await removeTestFixture(directory, expectedDirectory, expectedParent);
});

test("safely validates a not-yet-created fixture from its existing outside ancestor", async (t) => {
  const directory = await createTestFixture(t, "ai-skills-path-safe-missing-");
  const candidate = path.join(directory, "future", "fixture");
  assert.equal(await assertOutsideRepository(candidate), candidate);
  await assert.rejects(lstat(candidate), { code: "ENOENT" });
});

test("rejects the repository root and an existing descendant", async (t) => {
  await createTestFixture(t, "ai-skills-path-safe-direct-");
  await assert.rejects(assertOutsideRepository(repositoryRoot), /must be outside/);
  await assert.rejects(assertOutsideRepository(path.join(repositoryRoot, "project-bootstrap")), /must be outside/);
});

test("rejects a future fixture path beneath the repository without creating it", async (t) => {
  await createTestFixture(t, "ai-skills-path-safe-future-");
  const candidate = path.join(repositoryRoot, ".temporary-fixture-must-not-exist");
  await assert.rejects(assertOutsideRepository(candidate), /must be outside/);
  await assert.rejects(lstat(candidate), { code: "ENOENT" });
});

test("rejects a symlink alias into AI-SKILLS using its canonical target", async (t) => {
  const fixtureRoot = await createTestFixture(t, "ai-skills-path-safe-symlink-");
  const target = await realpath(repositoryRoot);
  const alias = path.join(fixtureRoot, "repository-link");
  if (!await createAliasOrSkip(t, target, alias, "dir", "Directory symlink")) return;
  try {
    assert.equal(await realpath(alias), target);
    await assert.rejects(assertOutsideRepository(alias), /must be outside/);
    await assert.rejects(assertSystemTempOutsideRepository(alias), /must be outside/);
    await assert.rejects(createGitTestOptions(alias), /must be outside/);
    await assert.rejects(removeTestFixture(alias, target, await realpath(fixtureRoot)), /must be outside/);
    assert.equal(await realpath(alias), target, "cleanup must not remove or traverse the repository target");
  } finally {
    await removeDirectoryAlias(alias);
  }
});

test("rejects a Windows junction alias into an AI-SKILLS descendant", async (t) => {
  if (process.platform !== "win32") {
    t.skip("Windows junction creation is only supported on Windows.");
    return;
  }
  const fixtureRoot = await createTestFixture(t, "ai-skills-path-safe-junction-");
  const target = await realpath(path.join(repositoryRoot, "project-bootstrap"));
  const alias = path.join(fixtureRoot, "repository-junction");
  if (!await createAliasOrSkip(t, target, alias, "junction", "Windows junction")) return;
  try {
    assert.equal(await realpath(alias), target);
    await assert.rejects(assertOutsideRepository(alias), /must be outside/);
    await assert.rejects(assertSystemTempOutsideRepository(alias), /must be outside/);
    await assert.rejects(createGitTestOptions(alias), /must be outside/);
    await assert.rejects(removeTestFixture(alias, target, await realpath(fixtureRoot)), /must be outside/);
    assert.equal(await realpath(alias), target, "cleanup must not remove or traverse the repository target");
  } finally {
    await removeDirectoryAlias(alias);
  }
});

test("refuses cleanup after the fixture root is substituted with a junction", async (t) => {
  if (process.platform !== "win32") {
    t.skip("Windows junction substitution test requires Windows.");
    return;
  }
  const directory = await createTestFixture(t, "ai-skills-path-safe-root-swap-");
  const parent = path.dirname(directory);
  const expectedDirectory = await realpath(directory);
  const expectedParent = await realpath(parent);
  const target = await realpath(repositoryRoot);
  const marker = path.join(directory, "fixture-marker.txt");
  const savedDirectory = `${directory}-saved`;
  await writeFile(marker, "fixture marker\n", "utf8");
  await rename(directory, savedDirectory);

  let aliasCreated = false;
  try {
    try {
      await symlink(target, directory, "junction");
      aliasCreated = true;
    } catch (error) {
      if (!isLinkCreationDenied(error)) throw error;
      t.skip(`Windows junction substitution creation was denied: ${error.code}: ${error.message}`);
      return;
    }

    assert.equal(await realpath(directory), target);
    await assert.rejects(removeTestFixture(directory, expectedDirectory, expectedParent), /must be outside/);
    assert.equal(await realpath(directory), target);
    assert.equal(await readFile(path.join(savedDirectory, "fixture-marker.txt"), "utf8"), "fixture marker\n");
  } finally {
    if (aliasCreated) await removeDirectoryAlias(directory);
    try {
      await lstat(savedDirectory);
      await rename(savedDirectory, directory);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
});

test("refuses cleanup after the fixture root is replaced by another directory at the same path", async (t) => {
  const directory = await createTestFixture(t, "ai-skills-path-safe-root-identity-");
  const parent = path.dirname(directory);
  const expectedDirectory = await realpath(directory);
  const expectedParent = await realpath(parent);
  const savedDirectory = `${directory}-saved`;
  await writeFile(path.join(directory, "original-marker.txt"), "original fixture\n", "utf8");
  await rename(directory, savedDirectory);
  await mkdir(directory);
  const replacementMarker = path.join(directory, "replacement-marker.txt");
  await writeFile(replacementMarker, "replacement fixture\n", "utf8");

  try {
    await assert.rejects(createGitTestOptions(directory, {}), /Unable to establish/);
    await assert.rejects(lstat(path.join(directory, ".git-test-environment")), { code: "ENOENT" });
    assert.deepEqual(await readdir(directory), ["replacement-marker.txt"]);
    await assert.rejects(removeTestFixture(directory, expectedDirectory, expectedParent), /Unable to establish/);
    assert.equal(await readFile(replacementMarker, "utf8"), "replacement fixture\n");
    assert.equal(await readFile(path.join(savedDirectory, "original-marker.txt"), "utf8"), "original fixture\n");
  } finally {
    await unlink(replacementMarker);
    await rmdir(directory);
    await rename(savedDirectory, directory);
  }
});

test("rejects an external junction substituted for a registered fixture before writing", async (t) => {
  if (process.platform !== "win32") {
    t.skip("Windows junction substitution test requires Windows.");
    return;
  }
  const container = await createTestFixture(t, "ai-skills-path-safe-options-junction-");
  const directory = await createTestFixture(t, "fixture-", { tempRoot: container });
  const target = path.join(container, "replacement-target");
  const savedDirectory = `${directory}-saved`;
  await mkdir(target);
  const marker = path.join(target, "marker.txt");
  await writeFile(marker, "preserve target\n", "utf8");
  const expectedDirectory = await realpath(directory);
  const expectedParent = await realpath(path.dirname(directory));
  await rename(directory, savedDirectory);

  let aliasCreated = false;
  try {
    try {
      await symlink(target, directory, "junction");
      aliasCreated = true;
    } catch (error) {
      if (!isLinkCreationDenied(error)) throw error;
      t.skip(`Windows junction substitution creation was denied: ${error.code}: ${error.message}`);
      return;
    }

    await assert.rejects(createGitTestOptions(directory, {}), /Unable to establish/);
    await assert.rejects(lstat(path.join(target, ".git-test-environment")), { code: "ENOENT" });
    assert.equal(await readFile(marker, "utf8"), "preserve target\n");
  } finally {
    if (aliasCreated) await removeDirectoryAlias(directory);
    await rename(savedDirectory, directory);
    await removeTestFixture(directory, expectedDirectory, expectedParent);
  }
});

test("refuses cleanup after the fixture parent is substituted with a junction", async (t) => {
  if (process.platform !== "win32") {
    t.skip("Windows junction substitution test requires Windows.");
    return;
  }
  const container = await createTestFixture(t, "ai-skills-path-safe-parent-swap-");
  const parent = path.join(container, "parent");
  const savedParent = path.join(container, "saved-parent");
  await mkdir(parent);
  const child = await createTestFixture(t, "fixture-", { tempRoot: parent });
  await writeFile(path.join(child, "fixture-marker.txt"), "fixture marker\n", "utf8");
  const expectedParent = await realpath(parent);
  const expectedChild = await realpath(child);
  const target = await realpath(repositoryRoot);
  await rename(parent, savedParent);

  let aliasCreated = false;
  try {
    try {
      await symlink(target, parent, "junction");
      aliasCreated = true;
    } catch (error) {
      if (!isLinkCreationDenied(error)) throw error;
      t.skip(`Windows junction substitution creation was denied: ${error.code}: ${error.message}`);
      return;
    }

    assert.equal(await realpath(parent), target);
    await assert.rejects(removeTestFixture(child, expectedChild, expectedParent), /must be outside/);
    assert.equal(await realpath(parent), target);
    assert.equal(await readFile(path.join(savedParent, path.basename(child), "fixture-marker.txt"), "utf8"), "fixture marker\n");
  } finally {
    if (aliasCreated) await removeDirectoryAlias(parent);
    try {
      await lstat(savedParent);
      await rename(savedParent, parent);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
    await removeTestFixture(child, expectedChild, expectedParent);
  }
});

test("refuses cleanup after the fixture parent is replaced by another directory at the same path", async (t) => {
  const container = await createTestFixture(t, "ai-skills-path-safe-parent-identity-");
  const parent = path.join(container, "parent");
  const savedParent = path.join(container, "saved-parent");
  await mkdir(parent);
  const child = await createTestFixture(t, "fixture-", { tempRoot: parent });
  const expectedParent = await realpath(parent);
  const expectedChild = await realpath(child);
  await writeFile(path.join(child, "fixture-marker.txt"), "original child\n", "utf8");
  await rename(parent, savedParent);
  await mkdir(parent);

  try {
    await assert.rejects(createGitTestOptions(child, {}), /Unable to establish/);
    await assert.rejects(lstat(path.join(child, ".git-test-environment")), { code: "ENOENT" });
    await assert.rejects(removeTestFixture(child, expectedChild, expectedParent), /Unable to establish/);
    assert.equal(await readFile(path.join(savedParent, path.basename(child), "fixture-marker.txt"), "utf8"), "original child\n");
  } finally {
    await rmdir(parent);
    await rename(savedParent, parent);
  }
  await removeTestFixture(child, expectedChild, expectedParent);
});

test("fails closed when canonical path resolution returns an unexpected error", async (t) => {
  const fixtureRoot = await createTestFixture(t, "ai-skills-path-safe-resolution-");
  const candidate = path.join(fixtureRoot, "existing-candidate");
  await mkdir(candidate);
  const failingRealpath = async (candidatePath) => {
    if (path.resolve(candidatePath) === path.resolve(candidate)) {
      const error = new Error("simulated canonical resolution failure");
      error.code = "EIO";
      throw error;
    }
    return realpath(candidatePath);
  };
  await assert.rejects(assertOutsideRepository(candidate, { realpathImpl: failingRealpath }), /Unable to establish the canonical fixture path/);
});

test("cleanup fails closed and leaves the fixture when canonical identity cannot be re-established", async (t) => {
  const directory = await createTestFixture(t, "ai-skills-path-safe-cleanup-error-");
  const expectedDirectory = await realpath(directory);
  const expectedParent = await realpath(path.dirname(directory));
  const marker = path.join(directory, "fixture-marker.txt");
  await writeFile(marker, "keep on uncertainty\n", "utf8");
  const failingRealpath = async (candidatePath) => {
    if (path.resolve(candidatePath) === path.resolve(directory)) {
      const error = new Error("simulated cleanup resolution failure");
      error.code = "EIO";
      throw error;
    }
    return realpath(candidatePath);
  };

  await assert.rejects(
    removeTestFixture(directory, expectedDirectory, expectedParent, { realpathImpl: failingRealpath }),
    /Unable to establish the canonical fixture path/
  );
  assert.equal(await readFile(marker, "utf8"), "keep on uncertainty\n");
  assert.equal(await realpath(directory), expectedDirectory);
});

test("rejects mixed-case Windows paths with either separator style", {
  skip: process.platform === "win32" ? false : "Windows case-insensitive path comparison requires Windows."
}, async (t) => {
  await createTestFixture(t, "ai-skills-path-safe-windows-case-");
  const candidate = `${repositoryRoot.toUpperCase().replaceAll("\\", "/")}/NONEXISTENT-FIXTURE`;
  await assert.rejects(assertOutsideRepository(candidate), /must be outside/);
});
