import { spawn } from "node:child_process";
import { lstat } from "node:fs/promises";
import path from "node:path";

function validateAbsolutePath(targetPath) {
  if (typeof targetPath !== "string" || targetPath.trim() === "") return "An explicit target path is required.";
  if (/^(?:\\\\|\/\/)/.test(targetPath)) return "UNC target paths are not allowed.";
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(targetPath)) return "Target paths containing parent traversal components are not allowed.";
  if (path.sep === "\\" && /^[A-Za-z]:(?![\\/])/.test(targetPath)) return "Drive-relative target paths are not allowed.";
  if (!path.isAbsolute(targetPath)) return "An absolute target path is required.";
  if (path.resolve(targetPath) === path.parse(path.resolve(targetPath)).root) return "Filesystem roots cannot be Git initialization targets.";
  return null;
}

async function inspectTargetAndAncestors(targetPath) {
  const root = path.parse(targetPath).root;
  const parts = targetPath.slice(root.length).split(/[\\/]+/).filter(Boolean);
  let current = root;
  let info;
  try {
    info = await lstat(current, { bigint: true });
    if (info.isSymbolicLink()) return { error: "Symlinked filesystem roots are not allowed." };
    const directories = [current];
    for (const [index, part] of parts.entries()) {
      current = path.join(current, part);
      info = await lstat(current, { bigint: true });
      if (info.isSymbolicLink()) return { error: "Symlinked target path components are not allowed." };
      if (index < parts.length - 1 && !info.isDirectory()) return { error: "A target ancestor is not a directory." };
      directories.push(current);
    }
    if (!info?.isDirectory()) return { error: "Target path is not an existing directory." };

    for (const directory of directories) {
      const markerPath = path.join(directory, ".git");
      let marker;
      try {
        marker = await lstat(markerPath, { bigint: true });
      } catch (error) {
        if (error.code === "ENOENT" || error.code === "ENOTDIR") continue;
        return { error: `Git boundary could not be inspected (${error.code || "filesystem error"}).` };
      }
      if (marker.isSymbolicLink()) return { error: "A .git marker is a symlink; initialization was refused." };
      return {
        error: directory === targetPath
          ? "Target already contains a .git marker; initialization was refused."
          : "Target is inside a directory containing a .git marker; initialization was refused.",
        repositoryPath: directory
      };
    }
    return { targetPath, directories };
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return { error: "Target directory does not exist." };
    return { error: `Target path could not be inspected (${error.code || "filesystem error"}).` };
  }
}

function gitEnvironment() {
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith("GIT_"))),
    LC_ALL: "C",
    LANG: "C"
  };
}

function runGitBareProbe(directory, spawnImpl) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl("git", ["-C", directory, "rev-parse", "--is-bare-repository"], {
        cwd: directory,
        env: gitEnvironment(),
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (error) {
      resolve({ state: "error", code: error.code || "process error" });
      return;
    }

    let stdout = "";
    let stderr = "";
    let oversized = false;
    let settled = false;
    const maxOutput = 8192;
    child.stdout?.on("data", (chunk) => {
      if (stdout.length + chunk.length > maxOutput) oversized = true;
      else stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk) => {
      if (stderr.length + chunk.length > maxOutput) oversized = true;
      else stderr += chunk.toString("utf8");
    });
    child.once("error", (error) => {
      if (settled) return;
      settled = true;
      resolve({ state: "error", code: error.code || "process error" });
    });
    child.once("close", (code) => {
      if (settled) return;
      settled = true;
      if (oversized) {
        resolve({ state: "error", code: "unexpected probe output" });
      } else if (code === 0 && stdout.trim() === "true") {
        resolve({ state: "bare" });
      } else if (code === 0 && stdout.trim() === "false") {
        resolve({ state: "not-bare" });
      } else if (code === 128 && /^fatal: not a git repository(?:\b|\s|$)/i.test(stderr.trim())) {
        resolve({ state: "not-repository" });
      } else {
        resolve({ state: "error", code: `exit ${Number.isInteger(code) ? code : "unknown"}` });
      }
    });
  });
}

async function inspectGitRepositories(directories, spawnImpl) {
  // Check from the selected directory upward. `.git` markers are handled by
  // the existing path inspection; this probe additionally detects bare repos,
  // which have no `.git` child marker.
  for (const directory of [...directories].reverse()) {
    const probe = await runGitBareProbe(directory, spawnImpl);
    if (probe.state === "bare") {
      return { error: "Target is inside an existing bare Git repository; initialization was refused." };
    }
    if (probe.state === "error") {
      return { error: `Git repository state could not be determined (${probe.code}); initialization was refused.` };
    }
  }
  return {};
}

function runGitInit(targetPath, spawnImpl) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl("git", ["-C", targetPath, "init"], {
        cwd: targetPath,
        env: gitEnvironment(),
        shell: false,
        windowsHide: true,
        stdio: "ignore"
      });
    } catch (error) {
      resolve({ error: `Git initialization could not start (${error.code || "process error"}).` });
      return;
    }
    let settled = false;
    child.once("error", (error) => {
      if (settled) return;
      settled = true;
      resolve({ error: `Git initialization could not start (${error.code || "process error"}).` });
    });
    child.once("close", (code) => {
      if (settled) return;
      settled = true;
      resolve(code === 0 ? { success: true } : { error: `Git initialization failed (exit ${Number.isInteger(code) ? code : "unknown"}).` });
    });
  });
}

/** Initializes Git only in an explicit, existing target after marker checks and confirmation. */
export async function initGitTarget(targetPath, { confirmation = false, spawnImpl = spawn } = {}) {
  const invalid = validateAbsolutePath(targetPath);
  if (invalid) return { status: "BLOCKED", targetPath: null, errors: [invalid] };
  const resolvedTargetPath = path.resolve(targetPath);
  const inspected = await inspectTargetAndAncestors(resolvedTargetPath);
  if (inspected.error) return { status: "BLOCKED", targetPath: resolvedTargetPath, errors: [inspected.error] };
  if (confirmation !== true) {
    return { status: "BLOCKED", targetPath: resolvedTargetPath, errors: ["Explicit confirmation: true is required before Git initialization."] };
  }
  const repositoryState = await inspectGitRepositories(inspected.directories, spawnImpl);
  if (repositoryState.error) return { status: "BLOCKED", targetPath: resolvedTargetPath, errors: [repositoryState.error] };

  // Repeat boundary checks immediately before invoking Git. Portable path APIs
  // still leave a TOCTOU window if an ancestor changes concurrently.
  const finalCheck = await inspectTargetAndAncestors(resolvedTargetPath);
  if (finalCheck.error) return { status: "BLOCKED", targetPath: resolvedTargetPath, errors: [finalCheck.error] };
  const finalRepositoryState = await inspectGitRepositories(finalCheck.directories, spawnImpl);
  if (finalRepositoryState.error) return { status: "BLOCKED", targetPath: resolvedTargetPath, errors: [finalRepositoryState.error] };
  const result = await runGitInit(resolvedTargetPath, spawnImpl);
  if (result.error) return { status: "FAILED", targetPath: resolvedTargetPath, errors: [result.error] };
  return { status: "SUCCEEDED", targetPath: resolvedTargetPath, errors: [], message: "Initialized Git in the selected target directory only." };
}
