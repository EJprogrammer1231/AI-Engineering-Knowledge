import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const ALLOWED_ROOTS = [
  "00-core", "01-universal-skills", "02-specialized-skills",
  "03-technology-adapters", "04-agent-adapters", "08-governance",
  "09-shared-knowledge", "10-workflows", "11-templates",
  ".agents/skills"
];
const EXCLUDED_NAMES = new Set([".git", ".knowledge-updater", "node_modules", "12-archive", "dist", "build"]);
const SENSITIVE = /(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:api[_-]?key|secret|password|access[_-]?token)\s*[:=]\s*[^\s]{8,}|\b(?:sk|ghp|github_pat)_[A-Za-z0-9_]{20,}|(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql):\/\/[^\s]+:[^\s]+@)/i;
const PERSONAL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

function normalize(relativePath) {
  return relativePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function hashContent(content) {
  return createHash("sha256").update(content).digest("hex");
}

function fileIdentity(info) {
  return {
    dev: info.dev,
    ino: info.ino,
    size: info.size,
    mtimeMs: info.mtimeMs,
    ctimeMs: info.ctimeMs
  };
}

function sameIdentity(left, right) {
  return left.dev === right.dev &&
    left.ino === right.ino &&
    left.size === right.size &&
    left.mtimeMs === right.mtimeMs &&
    left.ctimeMs === right.ctimeMs;
}

function sameRenamedIdentity(left, right) {
  return left.dev === right.dev &&
    left.ino === right.ino &&
    left.size === right.size;
}

async function lstatOrMissing(targetPath) {
  try {
    return await lstat(targetPath);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function assertRegularDirectory(info, targetPath) {
  if (info.isSymbolicLink()) throw new Error(`Sync destination parent is a symbolic link: ${targetPath}`);
  if (!info.isDirectory()) throw new Error(`Sync destination parent must be a directory: ${targetPath}`);
}

async function inspectDestination(targetRoot, relativePath, sourceHash) {
  const rootInfo = await lstatOrMissing(targetRoot);
  if (!rootInfo) return { destinationState: "CREATE", destinationHash: null, destinationIdentity: null };
  assertRegularDirectory(rootInfo, targetRoot);

  const parts = relativePath.split("/");
  let parentPath = targetRoot;
  for (const part of parts.slice(0, -1)) {
    parentPath = path.join(parentPath, part);
    const parentInfo = await lstatOrMissing(parentPath);
    if (!parentInfo) return { destinationState: "CREATE", destinationHash: null, destinationIdentity: null };
    assertRegularDirectory(parentInfo, parentPath);
  }

  const destinationPath = path.join(targetRoot, ...parts);
  const info = await lstatOrMissing(destinationPath);
  if (!info) return { destinationState: "CREATE", destinationHash: null, destinationIdentity: null };
  if (info.isSymbolicLink()) throw new Error(`Sync destination is a symbolic link: ${destinationPath}`);
  if (!info.isFile()) throw new Error(`Sync destination must be a regular file: ${destinationPath}`);

  const content = await readFile(destinationPath);
  let afterRead;
  try {
    afterRead = await lstat(destinationPath);
  } catch (error) {
    throw new Error(`Sync destination changed while being inspected: ${destinationPath}`, { cause: error });
  }
  if (afterRead.isSymbolicLink() || !afterRead.isFile() || !sameIdentity(fileIdentity(info), fileIdentity(afterRead))) {
    throw new Error(`Sync destination changed while being inspected: ${destinationPath}`);
  }

  const destinationHash = hashContent(content);
  return {
    destinationState: destinationHash === sourceHash ? "UNCHANGED" : "UPDATE",
    destinationHash,
    destinationIdentity: fileIdentity(afterRead)
  };
}

export function validateSyncCandidate(relativePath, content) {
  const normalized = normalize(relativePath);
  if (!normalized.endsWith(".md")) return { eligible: false, reason: "Only Markdown knowledge is synchronizable." };
  if (!ALLOWED_ROOTS.some((root) => normalized === root || normalized.startsWith(`${root}/`))) {
    return { eligible: false, reason: "Path is outside canonical reusable-knowledge folders." };
  }
  if (normalized.split("/").some((part) => EXCLUDED_NAMES.has(part) || part === "..")) {
    return { eligible: false, reason: "Excluded or traversal path." };
  }
  if (SENSITIVE.test(content) || PERSONAL.test(content)) {
    return { eligible: false, reason: "Secret or personal-data pattern detected." };
  }
  return { eligible: true, reason: "Eligible reusable knowledge candidate." };
}

export async function planSync(sourceRoot, targetRepository, candidatePaths) {
  const source = path.resolve(sourceRoot);
  const target = path.resolve(targetRepository);
  const actions = [];
  for (const candidate of candidatePaths.map(normalize)) {
    if (candidate.includes("..")) {
      actions.push({ path: candidate, status: "REJECTED", reason: "Traversal is not allowed." });
      continue;
    }
    const sourcePath = path.join(source, ...candidate.split("/"));
    let sourceContent;
    try { sourceContent = await readFile(sourcePath); }
    catch (error) { actions.push({ path: candidate, status: "REJECTED", reason: "Candidate could not be read." }); continue; }
    const content = sourceContent.toString("utf8");
    const validation = validateSyncCandidate(candidate, content);
    if (!validation.eligible) {
      actions.push({ path: candidate, status: "REJECTED", reason: validation.reason });
      continue;
    }
    const sourceHash = hashContent(sourceContent);
    const destination = await inspectDestination(target, candidate, sourceHash);
    actions.push({
      path: candidate,
      status: "READY",
      sourceHash,
      ...destination,
      reason: validation.reason
    });
  }
  return { source, target, actions, publishable: actions.some((item) => item.status === "READY" && item.destinationState !== "UNCHANGED") };
}

export function runGit(repository, args, { input = null } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("git", ["-C", repository, ...args], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout.trim()) : reject(new Error(`Git ${args[0] || ""} failed: ${stderr.trim()}`)));
    if (input !== null) child.stdin.end(input);
    else child.stdin.end();
  });
}

async function getStagedPaths(repository, gitRunner) {
  const output = await gitRunner(repository, ["diff", "--cached", "--name-only", "-z"]);
  return output.split("\0").filter(Boolean);
}

function parseStagedEntries(output) {
  const entries = [];
  for (const record of String(output).split("\0").filter(Boolean)) {
    const tabIndex = record.indexOf("\t");
    if (tabIndex < 1) throw new Error("Git staged index returned a malformed record.");
    const metadata = record.slice(0, tabIndex).trim().split(/\s+/);
    if (metadata.length !== 3) throw new Error("Git staged index returned a malformed stage record.");
    const stagedPath = record.slice(tabIndex + 1).replaceAll("\\", "/");
    if (!stagedPath) throw new Error("Git staged index returned an empty path.");
    entries.push({ mode: metadata[0], oid: metadata[1], stage: metadata[2], path: stagedPath });
  }
  return entries;
}

async function getStagedEntries(repository, gitRunner, commitPaths) {
  const output = await gitRunner(repository, ["ls-files", "--stage", "-z", "--", ...commitPaths]);
  return parseStagedEntries(output);
}

function comparePathSets(actual, expected) {
  const actualSet = [...new Set(actual)].sort();
  const expectedSet = [...new Set(expected)].sort();
  return actualSet.length === expectedSet.length &&
    actualSet.every((item, index) => item === expectedSet[index]);
}

function assertExpectedPlan(expectedPlan, currentPlan) {
  if (!expectedPlan) return;
  if (expectedPlan.source !== currentPlan.source ||
      expectedPlan.target !== currentPlan.target ||
      !Array.isArray(expectedPlan.actions) ||
      expectedPlan.actions.length !== currentPlan.actions.length) {
    throw new Error("Sync plan changed since planning; review the current plan before applying.");
  }
  for (let index = 0; index < currentPlan.actions.length; index += 1) {
    const expected = expectedPlan.actions[index];
    const current = currentPlan.actions[index];
    if (!expected ||
        expected.path !== current.path ||
        expected.status !== current.status ||
        expected.sourceHash !== current.sourceHash ||
        expected.destinationState !== current.destinationState ||
        expected.destinationHash !== current.destinationHash ||
        JSON.stringify(expected.destinationIdentity) !== JSON.stringify(current.destinationIdentity)) {
      throw new Error(`Sync destination or source changed since planning: ${current.path}`);
    }
  }
}

async function assertCleanIndex(repository, gitRunner) {
  const stagedPaths = await getStagedPaths(repository, gitRunner);
  if (stagedPaths.length) {
    throw new Error(`Commit-enabled sync requires a clean Git index; staged paths found: ${stagedPaths.join(", ")}`);
  }
}

async function ensureSafeParentDirectories(targetRoot, relativePath) {
  const rootInfo = await lstatOrMissing(targetRoot);
  if (!rootInfo) await mkdir(targetRoot);
  else assertRegularDirectory(rootInfo, targetRoot);

  let parentPath = targetRoot;
  for (const part of relativePath.split("/").slice(0, -1)) {
    parentPath = path.join(parentPath, part);
    const parentInfo = await lstatOrMissing(parentPath);
    if (!parentInfo) {
      await mkdir(parentPath);
      const createdInfo = await lstat(parentPath);
      assertRegularDirectory(createdInfo, parentPath);
    } else {
      assertRegularDirectory(parentInfo, parentPath);
    }
  }
}

async function applyAtomicUpdate(sourceContent, sourceHash, targetRoot, relativePath, destinationPath, action, beforeRename) {
  const temporaryPath = path.join(
    path.dirname(destinationPath),
    `.${path.basename(destinationPath)}.${randomUUID()}.tmp`
  );
  let temporaryIdentity;
  try {
    await writeFile(temporaryPath, sourceContent, { encoding: null, flag: "wx" });
    temporaryIdentity = fileIdentity(await lstat(temporaryPath));
    if (beforeRename) await beforeRename({ destinationPath, action });

    const destination = await inspectDestination(targetRoot, relativePath, sourceHash);
    if (destination.destinationState !== action.destinationState ||
        destination.destinationHash !== action.destinationHash ||
        JSON.stringify(destination.destinationIdentity) !== JSON.stringify(action.destinationIdentity)) {
      throw new Error(`Sync destination changed since planning: ${action.path}`);
    }

    await rename(temporaryPath, destinationPath);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }

  const finalInfo = await lstat(destinationPath);
  if (finalInfo.isSymbolicLink() || !finalInfo.isFile()) {
    throw new Error(`Sync destination became unsupported after replacement: ${destinationPath}`);
  }
  if (!sameRenamedIdentity(temporaryIdentity, fileIdentity(finalInfo))) {
    throw new Error(`Sync destination changed identity after replacement: ${destinationPath}`);
  }
  const finalContent = await readFile(destinationPath);
  if (hashContent(finalContent) !== sourceHash) {
    throw new Error(`Sync destination content differs after replacement: ${destinationPath}`);
  }
}

async function verifyStagedBlobs(repository, gitRunner, plan, commitPaths) {
  const stagedPaths = await getStagedPaths(repository, gitRunner);
  if (!comparePathSets(stagedPaths, commitPaths)) {
    throw new Error(`Staged paths differ from the approved sync set. Expected: ${commitPaths.join(", ")}; actual: ${stagedPaths.join(", ")}`);
  }
  const stagedEntries = await getStagedEntries(repository, gitRunner, commitPaths);
  if (!comparePathSets(stagedEntries.map((entry) => entry.path), commitPaths)) {
    throw new Error(`Staged index entries differ from the approved sync set. Expected: ${commitPaths.join(", ")}.`);
  }

  for (const entry of stagedEntries) {
    if (entry.stage !== "0") {
      throw new Error(`Unmerged staged index entry is not allowed: ${entry.path}`);
    }
    const action = plan.actions.find((item) => item.path === entry.path);
    if (!action) throw new Error(`Unexpected staged path: ${entry.path}`);
    const sourcePath = path.join(plan.source, ...entry.path.split("/"));
    const sourceContent = await readFile(sourcePath);
    if (hashContent(sourceContent) !== action.sourceHash) {
      throw new Error(`Sync source changed while staging: ${entry.path}`);
    }
    const stagedOid = (await gitRunner(
      repository,
      ["hash-object", "--stdin", `--path=${entry.path}`],
      { input: sourceContent }
    )).trim();
    if (entry.oid !== stagedOid) {
      throw new Error(`Staged blob differs from the planned content: ${entry.path}`);
    }
  }
}

export async function applySync(sourceRoot, targetRepository, candidatePaths, {
  authorize = false,
  createCommit = false,
  expectedPlan,
  beforeRename,
  gitRunner = runGit
} = {}) {
  if (!authorize) throw new Error("Owner authorization is required.");
  const target = path.resolve(targetRepository);
  if (createCommit) await assertCleanIndex(target, gitRunner);
  const plan = await planSync(sourceRoot, targetRepository, candidatePaths);
  assertExpectedPlan(expectedPlan, plan);
  if (!plan.publishable) return { status: "NOTHING_TO_SYNC", plan };
  for (const action of plan.actions) {
    if (action.status !== "READY" || action.destinationState === "UNCHANGED") continue;
    const sourcePath = path.join(plan.source, ...action.path.split("/"));
    const destinationPath = path.join(plan.target, ...action.path.split("/"));
    const currentSource = await readFile(sourcePath);
    if (hashContent(currentSource) !== action.sourceHash) {
      throw new Error(`Sync source changed since planning: ${action.path}`);
    }
    if (action.destinationState === "CREATE") {
      await ensureSafeParentDirectories(plan.target, action.path);
      const destination = await inspectDestination(plan.target, action.path, action.sourceHash);
      if (destination.destinationState !== "CREATE") {
        throw new Error(`Sync destination appeared after planning: ${action.path}`);
      }
      await writeFile(destinationPath, currentSource, { flag: "wx" });
      const createdInfo = await lstat(destinationPath);
      if (createdInfo.isSymbolicLink() || !createdInfo.isFile()) {
        throw new Error(`Sync destination became unsupported after creation: ${destinationPath}`);
      }
      const createdContent = await readFile(destinationPath);
      const afterRead = await lstat(destinationPath);
      if (afterRead.isSymbolicLink() || !afterRead.isFile() ||
          !sameIdentity(fileIdentity(createdInfo), fileIdentity(afterRead))) {
        throw new Error(`Sync destination changed while being created: ${destinationPath}`);
      }
      if (hashContent(createdContent) !== action.sourceHash) {
        throw new Error(`Sync destination content differs after creation: ${action.path}`);
      }
    } else {
      await applyAtomicUpdate(
        currentSource,
        action.sourceHash,
        plan.target,
        action.path,
        destinationPath,
        action,
        beforeRename
      );
    }
  }
  let commit;
  if (createCommit) {
    const commitPaths = plan.actions
      .filter((item) => item.status === "READY" && item.destinationState !== "UNCHANGED")
      .map((item) => item.path);
    if (!commitPaths.length) return { status: "APPLIED", plan, commit: null };
    await gitRunner(plan.target, ["add", "--", ...commitPaths]);
    await verifyStagedBlobs(plan.target, gitRunner, plan, commitPaths);
    await gitRunner(plan.target, ["commit", "-m", "Sync verified reusable AI-SKILLS knowledge", "--", ...commitPaths]);
    commit = await gitRunner(plan.target, ["rev-parse", "HEAD"]);
  }
  return { status: "APPLIED", plan, commit: commit || null };
}

export async function rollbackSync(targetRepository, commit) {
  if (!/^[0-9a-f]{7,64}$/i.test(commit || "")) throw new Error("A valid commit SHA is required.");
  await runGit(targetRepository, ["revert", "--no-edit", commit]);
  return { status: "ROLLED_BACK", targetRepository: path.resolve(targetRepository), revertedCommit: commit };
}

export async function pushSync(targetRepository, { authorize = false, remote = "origin", branch = "main" } = {}) {
  if (!authorize) throw new Error("Owner authorization is required.");
  await runGit(targetRepository, ["push", remote, `HEAD:${branch}`]);
  const head = await runGit(targetRepository, ["rev-parse", "HEAD"]);
  return { status: "PUSHED", targetRepository: path.resolve(targetRepository), remote, branch, head };
}

export async function verifySync(targetRepository, expectedCommit) {
  if (!/^[0-9a-f]{7,64}$/i.test(expectedCommit || "")) throw new Error("A valid commit SHA is required.");
  const head = await runGit(targetRepository, ["rev-parse", "HEAD"]);
  const status = await runGit(targetRepository, ["status", "--porcelain"]);
  return {
    status: head.startsWith(expectedCommit) ? "VERIFIED" : "COMMIT_MISMATCH",
    head,
    workingTreeClean: status.length === 0,
    expectedCommit
  };
}
