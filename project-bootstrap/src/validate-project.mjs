import { constants } from "node:fs";
import { lstat, open } from "node:fs/promises";
import path from "node:path";
import { detectProjectType } from "./detect-project.mjs";

const REQUIRED_FILES = ["README.md", "AGENTS.md", ".gitignore"];
const UNSUPPORTED_CHECKS = [
  "Application-specific correctness is not evaluated.",
  "Dependency health and installed package state are not evaluated.",
  "Application functionality, routes, and runtime behavior are not evaluated.",
  "Project scripts, tests, and build commands are not executed."
];

function isUncPath(value) {
  return /^(?:\\\\|\/\/)/.test(value);
}

function hasTraversal(value) {
  return /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(value);
}

function pathError(targetPath) {
  if (typeof targetPath !== "string" || targetPath.trim() === "") return "An explicit target path is required.";
  if (isUncPath(targetPath)) return "UNC target paths are not allowed.";
  if (hasTraversal(targetPath)) return "Target paths containing parent traversal components are not allowed.";
  if (path.sep === "\\" && /^[A-Za-z]:(?![\\/])/.test(targetPath)) return "Drive-relative target paths are not allowed.";
  if (!path.isAbsolute(targetPath)) return "An absolute target path is required.";
  return null;
}

async function inspectDirectory(targetPath) {
  const root = path.parse(targetPath).root;
  const parts = targetPath.slice(root.length).split(/[\\/]+/).filter(Boolean);
  let current = root;
  let info;
  try {
    info = await lstat(current, { bigint: true });
  } catch (error) {
    return { error: `Target filesystem root could not be inspected (${error.code || "filesystem error"}).` };
  }
  if (info.isSymbolicLink()) return { error: "A symlinked filesystem root is not allowed." };
  for (const part of parts) {
    current = path.join(current, part);
    try {
      info = await lstat(current, { bigint: true });
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return { error: "Target directory does not exist." };
      return { error: `Target directory could not be inspected (${error.code || "filesystem error"}).` };
    }
    if (info.isSymbolicLink()) return { error: "Symlinked target path components are not allowed." };
    if (current !== targetPath && !info.isDirectory()) return { error: "A target ancestor is not a directory." };
  }
  if (!info.isDirectory()) return { error: "Target path is not a directory." };
  return { resolvedTargetPath: targetPath };
}

function sameIdentity(left, right) {
  if (left.dev !== right.dev) return false;
  if (left.ino !== 0n && right.ino !== 0n) return left.ino === right.ino;
  return left.size === right.size && left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs;
}

async function inspectRequiredFile(targetPath, name) {
  const filePath = path.join(targetPath, name);
  let before;
  try {
    before = await lstat(filePath, { bigint: true });
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") {
      return { path: name, status: "ERROR", message: "Required bootstrap file is missing." };
    }
    return { path: name, status: "ERROR", message: `Required bootstrap file could not be inspected (${error.code || "filesystem error"}).` };
  }
  if (before.isSymbolicLink()) return { path: name, status: "ERROR", message: "Required bootstrap file must not be a symlink." };
  if (!before.isFile()) return { path: name, status: "ERROR", message: "Required bootstrap path is not a regular file." };

  let handle;
  try {
    const noFollow = constants.O_NOFOLLOW || 0;
    handle = await open(filePath, constants.O_RDONLY | noFollow);
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile() || !sameIdentity(before, opened)) {
      return { path: name, status: "ERROR", message: "Required bootstrap file changed while it was being inspected." };
    }
    const after = await lstat(filePath, { bigint: true });
    if (after.isSymbolicLink() || !after.isFile() || !sameIdentity(opened, after)) {
      return { path: name, status: "ERROR", message: "Required bootstrap file changed while it was being inspected." };
    }
    return { path: name, status: "OK", message: "Regular file is readable." };
  } catch (error) {
    if (error.code === "ELOOP") return { path: name, status: "ERROR", message: "Required bootstrap file became a symlink." };
    return { path: name, status: "ERROR", message: `Required bootstrap file is not readable (${error.code || "filesystem error"}).` };
  } finally {
    await handle?.close().catch(() => {});
  }
}

/** Read-only checks for the three files managed by the bootstrap tool. */
export async function validateProject(targetPath) {
  const errors = [];
  const warnings = [];
  const invalid = pathError(targetPath);
  if (invalid) {
    return {
      status: "INVALID",
      targetPath: typeof targetPath === "string" ? targetPath : null,
      projectType: null,
      files: [],
      errors: [invalid],
      warnings,
      unsupportedChecks: [...UNSUPPORTED_CHECKS]
    };
  }

  const resolvedTargetPath = path.resolve(targetPath);
  if (resolvedTargetPath === path.parse(resolvedTargetPath).root) {
    return {
      status: "INVALID",
      targetPath: resolvedTargetPath,
      projectType: null,
      files: [],
      errors: ["Filesystem roots cannot be validated as project targets."],
      warnings,
      unsupportedChecks: [...UNSUPPORTED_CHECKS]
    };
  }
  const directory = await inspectDirectory(resolvedTargetPath);
  if (directory.error) {
    return {
      status: "INVALID",
      targetPath: resolvedTargetPath,
      projectType: null,
      files: [],
      errors: [directory.error],
      warnings,
      unsupportedChecks: [...UNSUPPORTED_CHECKS]
    };
  }

  const detection = await detectProjectType(resolvedTargetPath);
  for (const warning of detection.warnings) {
    if (warning.includes("malformed JSON")) warnings.push("package.json is malformed; parser details were omitted.");
    else warnings.push("Project detection reported an uncertainty or skipped inspection; details are available in the plan command.");
  }
  const files = [];
  for (const name of REQUIRED_FILES) files.push(await inspectRequiredFile(resolvedTargetPath, name));
  for (const file of files) {
    if (file.status === "ERROR") errors.push(`${file.path}: ${file.message}`);
  }

  return {
    status: errors.length ? "INVALID" : warnings.length ? "VALID_WITH_WARNINGS" : "VALID",
    targetPath: resolvedTargetPath,
    projectType: detection.projectType,
    files,
    errors,
    warnings: [...new Set(warnings)],
    unsupportedChecks: [...UNSUPPORTED_CHECKS]
  };
}
