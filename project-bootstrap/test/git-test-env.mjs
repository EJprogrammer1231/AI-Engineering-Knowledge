import { lstat, mkdir, mkdtemp, realpath, rm, rmdir, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SAFE_INHERITED_NAMES = ["PATH", "PATHEXT", "SystemRoot", "WINDIR", "COMSPEC"];
const FIXTURE_RECORDS = new Map();

function isMissingPathError(error) {
  return error?.code === "ENOENT" || error?.code === "ENOTDIR";
}

function comparisonPath(value) {
  const normalized = path.normalize(value);
  if (process.platform !== "win32") return normalized;
  return normalized.replaceAll("/", "\\").toLowerCase();
}

function isWithin(parent, candidate) {
  const parentPath = comparisonPath(parent);
  const candidatePath = comparisonPath(candidate);
  const relative = path.relative(parentPath, candidatePath);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function resolutionFailure() {
  return new Error("Unable to establish the canonical fixture path; refusing to use or remove it.");
}

function sameCanonicalPath(left, right) {
  return typeof left === "string" && typeof right === "string"
    && comparisonPath(left) === comparisonPath(right);
}

function fixtureRecordKey(directoryPath) {
  return comparisonPath(path.resolve(directoryPath));
}

async function readDirectoryIdentity(directoryPath) {
  let entry;
  try {
    entry = await lstat(directoryPath, { bigint: true });
  } catch {
    throw resolutionFailure();
  }
  if (!entry.isDirectory() || entry.isSymbolicLink() || entry.ino === 0n) throw resolutionFailure();
  return { dev: entry.dev.toString(), ino: entry.ino.toString() };
}

function sameDirectoryIdentity(left, right) {
  return left?.dev === right?.dev && left?.ino === right?.ino;
}

async function assertStableDirectory(
  directoryPath,
  expectedCanonicalPath,
  realpathImpl = realpath,
  expectedIdentity
) {
  const canonicalPath = await assertOutsideRepository(directoryPath, { realpathImpl });
  if (!sameCanonicalPath(canonicalPath, expectedCanonicalPath)) throw resolutionFailure();

  const identity = await readDirectoryIdentity(directoryPath);
  if (expectedIdentity && !sameDirectoryIdentity(identity, expectedIdentity)) throw resolutionFailure();

  const revalidatedPath = await assertOutsideRepository(directoryPath, { realpathImpl });
  if (!sameCanonicalPath(revalidatedPath, expectedCanonicalPath)) throw resolutionFailure();
  const revalidatedIdentity = await readDirectoryIdentity(directoryPath);
  if (!sameDirectoryIdentity(identity, revalidatedIdentity)) throw resolutionFailure();
  if (expectedIdentity && !sameDirectoryIdentity(revalidatedIdentity, expectedIdentity)) throw resolutionFailure();
  return revalidatedPath;
}

async function canonicalizeIntendedPath(candidatePath, realpathImpl) {
  if (typeof candidatePath !== "string" || candidatePath.trim() === "") {
    throw new TypeError("A non-empty fixture path is required.");
  }

  let current = path.resolve(candidatePath);
  const missingSegments = [];

  while (true) {
    let existingEntry;
    try {
      existingEntry = await lstat(current);
    } catch (error) {
      if (!isMissingPathError(error)) throw resolutionFailure();
      const parent = path.dirname(current);
      if (parent === current) throw resolutionFailure();
      missingSegments.unshift(path.basename(current));
      current = parent;
      continue;
    }

    // An existing entry must resolve directly. A dangling or inaccessible
    // symlink is not treated as a missing path component.
    let canonicalExisting;
    try {
      canonicalExisting = await realpathImpl(current);
    } catch {
      throw resolutionFailure();
    }

    if (missingSegments.length > 0) {
      let ancestorInfo;
      try {
        ancestorInfo = await stat(canonicalExisting);
      } catch {
        throw resolutionFailure();
      }
      if (!ancestorInfo.isDirectory()) throw resolutionFailure();
      if (!existingEntry.isDirectory() && !existingEntry.isSymbolicLink()) throw resolutionFailure();
    }

    return path.resolve(canonicalExisting, ...missingSegments);
  }
}

/**
 * Canonicalizes existing paths and safely projects missing descendants from
 * their nearest existing directory. Resolution uncertainty always fails closed.
 */
export async function assertOutsideRepository(candidatePath, { realpathImpl = realpath } = {}) {
  let canonicalRoot;
  let canonicalCandidate;
  try {
    canonicalRoot = await realpathImpl(REPOSITORY_ROOT);
    canonicalCandidate = await canonicalizeIntendedPath(candidatePath, realpathImpl);
  } catch (error) {
    if (error?.message === "Git test fixtures must be outside the AI-SKILLS repository.") throw error;
    throw resolutionFailure();
  }

  if (isWithin(canonicalRoot, canonicalCandidate)) {
    throw new Error("Git test fixtures must be outside the AI-SKILLS repository.");
  }
  return canonicalCandidate;
}

export async function assertSystemTempOutsideRepository(tempPath) {
  return assertOutsideRepository(tempPath);
}

/** Create a temporary fixture only after checking both the temp root and result. */
export async function createTestFixture(testContext, prefix, { tempRoot = os.tmpdir() } = {}) {
  const canonicalTempRoot = await assertSystemTempOutsideRepository(tempRoot);
  const tempRootIdentity = await readDirectoryIdentity(canonicalTempRoot);
  await assertStableDirectory(canonicalTempRoot, canonicalTempRoot, realpath, tempRootIdentity);
  let directory;
  let fixtureIdentity;
  try {
    directory = await mkdtemp(path.join(canonicalTempRoot, prefix));
    const canonicalDirectory = await assertOutsideRepository(directory);
    const actualDirectory = await realpath(directory);
    const canonicalParent = await assertStableDirectory(
      path.dirname(directory),
      canonicalTempRoot,
      realpath,
      tempRootIdentity
    );
    if (!sameCanonicalPath(canonicalDirectory, actualDirectory)) {
      throw resolutionFailure();
    }
    fixtureIdentity = await readDirectoryIdentity(directory);
    await assertStableDirectory(directory, canonicalDirectory, realpath, fixtureIdentity);
    await assertStableDirectory(path.dirname(directory), canonicalTempRoot, realpath, tempRootIdentity);
    FIXTURE_RECORDS.set(fixtureRecordKey(directory), {
      canonicalDirectory,
      canonicalParent,
      fixtureIdentity,
      parentIdentity: tempRootIdentity
    });
    testContext.after(() => removeTestFixture(directory, canonicalDirectory, canonicalParent));
    return directory;
  } catch (error) {
    if (directory) {
      await removeUninitializedFixture(directory, canonicalTempRoot, tempRootIdentity, fixtureIdentity);
    }
    throw error;
  }
}

async function removeUninitializedFixture(directory, expectedTempRoot, expectedParentIdentity, expectedDirectoryIdentity) {
  if (!expectedDirectoryIdentity) return;
  try {
    const parentPath = path.dirname(directory);
    await assertStableDirectory(parentPath, expectedTempRoot, realpath, expectedParentIdentity);

    const canonicalDirectory = await assertOutsideRepository(directory);
    if (!sameCanonicalPath(canonicalDirectory, path.join(expectedTempRoot, path.basename(directory)))) return;
    if (!sameDirectoryIdentity(await readDirectoryIdentity(directory), expectedDirectoryIdentity)) return;

    await assertStableDirectory(parentPath, expectedTempRoot, realpath, expectedParentIdentity);
    if (!sameCanonicalPath(await assertOutsideRepository(directory), canonicalDirectory)) return;
    if (!sameDirectoryIdentity(await readDirectoryIdentity(directory), expectedDirectoryIdentity)) return;

    // Setup has not returned the fixture, so it must still be empty. rmdir
    // cannot recursively follow aliases or delete unexpected contents.
    await rmdir(directory);
  } catch {
    // On uncertainty, leave the path alone rather than risk deleting elsewhere.
  }
}

/** Remove only the same real, outside-repository directory created as a fixture. */
export async function removeTestFixture(
  directory,
  expectedCanonicalPath,
  expectedCanonicalParent,
  { realpathImpl = realpath } = {}
) {
  if (typeof expectedCanonicalParent !== "string" || expectedCanonicalParent.trim() === "") {
    throw resolutionFailure();
  }
  const parentPath = path.dirname(directory);
  const canonicalDirectory = await assertOutsideRepository(directory, { realpathImpl });
  if (!sameCanonicalPath(canonicalDirectory, expectedCanonicalPath)) throw resolutionFailure();

  const key = fixtureRecordKey(directory);
  const record = FIXTURE_RECORDS.get(key);
  if (!record) {
    try {
      await lstat(directory);
    } catch (error) {
      if (error?.code === "ENOENT") return;
      throw resolutionFailure();
    }
    throw resolutionFailure();
  }
  if (!sameCanonicalPath(record.canonicalDirectory, expectedCanonicalPath)
    || !sameCanonicalPath(record.canonicalParent, expectedCanonicalParent)) {
    throw resolutionFailure();
  }
  await assertStableDirectory(parentPath, expectedCanonicalParent, realpathImpl, record.parentIdentity);

  let entry;
  try {
    entry = await lstat(directory);
  } catch (error) {
    if (error?.code === "ENOENT") {
      FIXTURE_RECORDS.delete(key);
      return;
    }
    throw resolutionFailure();
  }
  if (!entry.isDirectory() || entry.isSymbolicLink()) throw resolutionFailure();
  if (!sameDirectoryIdentity(await readDirectoryIdentity(directory), record.fixtureIdentity)) throw resolutionFailure();

  await assertStableDirectory(parentPath, expectedCanonicalParent, realpathImpl, record.parentIdentity);
  const finalCanonicalDirectory = await assertOutsideRepository(directory, { realpathImpl });
  if (!sameCanonicalPath(finalCanonicalDirectory, expectedCanonicalPath)) throw resolutionFailure();
  if (!sameDirectoryIdentity(await readDirectoryIdentity(directory), record.fixtureIdentity)) throw resolutionFailure();

  // This is deliberately revalidated immediately before removal, but path
  // based validation and rm are not atomic against a concurrent replacement.
  await rm(directory, { recursive: true, force: false });
  FIXTURE_RECORDS.delete(key);
}

async function assertRegisteredFixtureRoot(fixtureRoot, realpathImpl = realpath) {
  const canonicalFixture = await assertOutsideRepository(fixtureRoot, { realpathImpl });
  const record = FIXTURE_RECORDS.get(fixtureRecordKey(fixtureRoot));
  if (!record || !sameCanonicalPath(canonicalFixture, record.canonicalDirectory)) throw resolutionFailure();

  await assertStableDirectory(
    path.dirname(fixtureRoot),
    record.canonicalParent,
    realpathImpl,
    record.parentIdentity
  );
  await assertStableDirectory(
    fixtureRoot,
    record.canonicalDirectory,
    realpathImpl,
    record.fixtureIdentity
  );
  return record;
}

/** Build Git subprocess options from a small safe allowlist and fixture-local config. */
export async function createGitTestOptions(
  fixtureRoot,
  sourceEnvironment = process.env,
  { realpathImpl = realpath } = {}
) {
  const fixtureRecord = await assertRegisteredFixtureRoot(fixtureRoot, realpathImpl);
  const canonicalFixtureRoot = fixtureRecord.canonicalDirectory;
  const settingsDirectory = path.join(canonicalFixtureRoot, ".git-test-environment");
  const canonicalSettingsDirectory = settingsDirectory;
  await assertRegisteredFixtureRoot(fixtureRoot, realpathImpl);
  await mkdir(settingsDirectory);
  const settingsIdentity = await readDirectoryIdentity(settingsDirectory);
  await assertStableDirectory(settingsDirectory, canonicalSettingsDirectory, realpathImpl, settingsIdentity);

  const home = path.join(settingsDirectory, "home");
  const canonicalHome = home;
  await assertRegisteredFixtureRoot(fixtureRoot, realpathImpl);
  await assertStableDirectory(settingsDirectory, canonicalSettingsDirectory, realpathImpl, settingsIdentity);
  await mkdir(home);
  const homeIdentity = await readDirectoryIdentity(home);
  await assertStableDirectory(home, canonicalHome, realpathImpl, homeIdentity);

  const globalConfig = path.join(settingsDirectory, "global-config");
  await assertRegisteredFixtureRoot(fixtureRoot, realpathImpl);
  await assertStableDirectory(settingsDirectory, canonicalSettingsDirectory, realpathImpl, settingsIdentity);
  await assertStableDirectory(home, canonicalHome, realpathImpl, homeIdentity);
  await writeFile(globalConfig, "", { encoding: "utf8", flag: "wx" });

  const environment = {};
  const sourceEntries = Object.entries(sourceEnvironment);
  for (const allowedName of SAFE_INHERITED_NAMES) {
    const entry = sourceEntries.find(([name]) => name.toLowerCase() === allowedName.toLowerCase());
    if (entry) environment[allowedName] = entry[1];
  }
  Object.assign(environment, {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: home,
    TEMP: fixtureRoot,
    TMP: fixtureRoot,
    TMPDIR: fixtureRoot,
    GIT_CONFIG_GLOBAL: globalConfig,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    LANG: "C",
    LC_ALL: "C"
  });

  return { env: environment, shell: false, windowsHide: true };
}
