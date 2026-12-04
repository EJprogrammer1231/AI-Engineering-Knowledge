import { lstat } from "node:fs/promises";
import path from "node:path";
import { detectProjectType } from "./detect-project.mjs";

const OUTPUT_NAMES = ["README.md", "AGENTS.md", ".gitignore"];
const PATH_LIMITATIONS = "Portable path checks retain a TOCTOU window and cannot reliably identify mapped drives or mounted network filesystems; callers must supply a local target.";

function unknownDetection(reason) {
  return {
    projectType: "unknown",
    confidence: "low",
    confidenceReason: reason,
    evidence: [],
    warnings: []
  };
}

function blockedOutputs(reason) {
  return OUTPUT_NAMES.map((name) => ({
    path: name,
    action: "BLOCKED",
    reason
  }));
}

function basePlan(targetPath) {
  return {
    targetPath: typeof targetPath === "string" ? targetPath : null,
    resolvedTargetPath: null,
    projectName: null,
    detection: unknownDetection("Detection was not run because the target path is invalid or unsafe."),
    git: {
      status: "not-inspected",
      root: null,
      enclosingRoots: []
    },
    plannedFiles: blockedOutputs("Target path has not passed safety checks."),
    warnings: [],
    blockingErrors: [],
    status: "BLOCKED"
  };
}

function pathHasParentTraversal(input) {
  return /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(input);
}

function isUncPath(input) {
  return /^(?:\\\\|\/\/)/.test(input);
}

function isDriveRelativePath(input) {
  return path.sep === "\\" && /^[A-Za-z]:(?![\\/])/.test(input);
}

function isMissingError(error) {
  return error.code === "ENOENT" || error.code === "ENOTDIR";
}

function errorDescription(error) {
  return error.code ? ` (${error.code})` : "";
}

async function lstatOrMissing(targetPath) {
  try {
    return await lstat(targetPath, { bigint: true });
  } catch (error) {
    if (isMissingError(error)) return null;
    throw error;
  }
}

async function validateTarget(targetPath) {
  if (typeof targetPath !== "string" || targetPath.trim() === "") {
    return { error: "An explicit, non-empty target path is required." };
  }
  if (isUncPath(targetPath)) {
    return { error: "UNC target paths are not allowed." };
  }
  if (pathHasParentTraversal(targetPath)) {
    return { error: "Target paths containing parent traversal components are not allowed." };
  }
  if (isDriveRelativePath(targetPath)) {
    return { error: "Drive-relative target paths are ambiguous and are not allowed." };
  }

  const absolutePath = path.resolve(targetPath);
  if (isUncPath(absolutePath)) {
    return { error: "Resolved UNC target paths are not allowed.", resolvedPath: absolutePath };
  }
  const root = path.parse(absolutePath).root;
  if (absolutePath === root) {
    return { error: "Filesystem roots cannot be bootstrap targets.", resolvedPath: absolutePath };
  }

  const parts = absolutePath.slice(root.length).split(/[\\/]+/).filter(Boolean);
  const components = [root];
  let currentPath = root;
  let info;
  try {
    info = await lstat(currentPath, { bigint: true });
    if (info.isSymbolicLink()) {
      return { error: `Symlinked filesystem root is not allowed: ${currentPath}`, resolvedPath: absolutePath };
    }
    for (const [index, part] of parts.entries()) {
      currentPath = path.join(currentPath, part);
      info = await lstatOrMissing(currentPath);
      if (!info) {
        return { missing: true, resolvedPath: absolutePath, components };
      }
      if (info.isSymbolicLink()) {
        return { error: `Symlinked target path component is not allowed: ${currentPath}`, resolvedPath: absolutePath };
      }
      if (index < parts.length - 1 && !info.isDirectory()) {
        return { error: `Target ancestor is not a directory: ${currentPath}`, resolvedPath: absolutePath };
      }
      components.push(currentPath);
    }
  } catch (error) {
    return {
      error: `Target path could not be inspected${errorDescription(error)}.`,
      resolvedPath: absolutePath
    };
  }

  if (!info.isDirectory()) {
    return { error: "Target path is not an existing directory.", resolvedPath: absolutePath, components };
  }
  return { resolvedPath: absolutePath, components };
}

async function inspectGitBoundary(components, targetPath) {
  const roots = [];
  for (const directory of components) {
    const markerPath = path.join(directory, ".git");
    const marker = await lstatOrMissing(markerPath);
    if (!marker) continue;
    if (marker.isSymbolicLink()) {
      return { error: `Git marker is a symlink and cannot be inspected safely: ${markerPath}` };
    }
    if (!marker.isDirectory() && !marker.isFile()) {
      return { error: `Git marker has an unsupported file type: ${markerPath}` };
    }
    roots.push({ path: directory, markerType: marker.isDirectory() ? "directory" : "file" });
  }

  const targetRoot = roots.find((item) => item.path === targetPath);
  if (targetRoot) {
    return {
      boundary: {
        status: "target-repository-root",
        root: targetPath,
        markerType: targetRoot.markerType,
        enclosingRoots: roots.filter((item) => item.path !== targetPath).map((item) => item.path)
      }
    };
  }

  const nearest = roots.at(-1);
  if (!nearest) {
    return { boundary: { status: "outside-repository", root: null, markerType: null, enclosingRoots: [] } };
  }

  const status = nearest.path === path.dirname(targetPath)
    ? "parent-repository"
    : "nested-in-repository";
  return {
    boundary: {
      status,
      root: nearest.path,
      markerType: nearest.markerType,
      enclosingRoots: roots.slice(0, -1).map((item) => item.path)
    }
  };
}

async function planOutputFiles(targetPath, warnings, blockingErrors) {
  const plannedFiles = [];
  for (const name of OUTPUT_NAMES) {
    const filePath = path.join(targetPath, name);
    try {
      const info = await lstatOrMissing(filePath);
      if (!info) {
        plannedFiles.push({ path: name, action: "CREATE", reason: "Path does not exist." });
      } else if (info.isFile() && !info.isSymbolicLink()) {
        plannedFiles.push({ path: name, action: "SKIP_EXISTING", reason: "Existing file will be preserved." });
      } else {
        const reason = info.isSymbolicLink()
          ? "Existing path is a symlink and is unsafe to replace."
          : "Existing path is not a regular file and is unsafe to replace.";
        plannedFiles.push({ path: name, action: "BLOCKED", reason });
        blockingErrors.push(`${name}: ${reason}`);
      }
    } catch (error) {
      const warning = `Could not inspect ${name}${errorDescription(error)}.`;
      warnings.push(warning);
      plannedFiles.push({ path: name, action: "BLOCKED", reason: warning });
      blockingErrors.push(warning);
    }
  }
  return plannedFiles;
}

/**
 * Builds a deterministic read-only plan for the three v1 bootstrap filenames.
 * It inspects target metadata and delegates project classification to Step 1;
 * it never creates, overwrites, initializes, or otherwise mutates anything.
 */
export async function planBootstrap(targetPath) {
  const plan = basePlan(targetPath);
  const target = await validateTarget(targetPath);
  if (target.resolvedPath) {
    plan.resolvedTargetPath = target.resolvedPath;
    plan.projectName = path.basename(target.resolvedPath) || null;
  }

  if (target.error) {
    plan.blockingErrors.push(target.error);
    plan.plannedFiles = blockedOutputs(target.error);
    return plan;
  }

  if (target.missing) {
    plan.detection = await detectProjectType(target.resolvedPath);
    plan.warnings.push(...plan.detection.warnings);
    const error = "Target directory does not exist; the planner will not create it.";
    plan.blockingErrors.push(error);
    plan.plannedFiles = blockedOutputs(error);
    return plan;
  }

  plan.detection = await detectProjectType(target.resolvedPath);
  plan.warnings.push(...plan.detection.warnings);
  plan.warnings.push(PATH_LIMITATIONS);

  let gitInspection;
  try {
    gitInspection = await inspectGitBoundary(target.components, target.resolvedPath);
  } catch (error) {
    gitInspection = { error: `Git boundary could not be inspected${errorDescription(error)}.` };
  }
  if (gitInspection.error) {
    plan.blockingErrors.push(gitInspection.error);
    plan.git = { status: "blocked", root: null, enclosingRoots: [] };
    plan.plannedFiles = blockedOutputs(gitInspection.error);
    return plan;
  }

  plan.git = gitInspection.boundary;
  if (plan.git.status === "outside-repository") {
    plan.warnings.push("Target is outside an existing Git repository; no Git initialization is planned.");
  } else {
    plan.warnings.push(`Existing Git boundary detected (${plan.git.status}) at ${plan.git.root}; no Git operation is planned.`);
    plan.warnings.push("Git boundaries are inferred from .git markers; Git history was not validated by invoking Git.");
  }

  plan.plannedFiles = await planOutputFiles(target.resolvedPath, plan.warnings, plan.blockingErrors);
  if (plan.blockingErrors.length) {
    plan.status = "BLOCKED";
  } else if (["unknown", "ambiguous"].includes(plan.detection.projectType)) {
    plan.status = "REVIEW_REQUIRED";
    plan.warnings.push("Project type is unknown or ambiguous; review detection evidence before applying any future plan.");
  } else {
    plan.status = "READY";
  }
  return plan;
}
