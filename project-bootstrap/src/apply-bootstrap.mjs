import { lstat, writeFile } from "node:fs/promises";
import path from "node:path";
import { planBootstrap } from "./plan-bootstrap.mjs";
import { resolveTemplates } from "./resolve-templates.mjs";

const OUTPUT_NAMES = ["README.md", "AGENTS.md", ".gitignore"];

function lstatOrMissing(filePath) {
  return lstat(filePath, { bigint: true }).catch((error) => {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
    throw error;
  });
}

function planIdentity(plan) {
  return JSON.stringify({
    targetPath: plan?.targetPath,
    resolvedTargetPath: plan?.resolvedTargetPath,
    projectName: plan?.projectName,
    detection: {
      projectType: plan?.detection?.projectType,
      confidence: plan?.detection?.confidence,
      confidenceReason: plan?.detection?.confidenceReason,
      evidence: plan?.detection?.evidence,
      warnings: plan?.detection?.warnings
    },
    git: {
      status: plan?.git?.status,
      root: plan?.git?.root,
      markerType: plan?.git?.markerType,
      enclosingRoots: plan?.git?.enclosingRoots
    },
    plannedFiles: plan?.plannedFiles?.map(({ path: filePath, action, reason }) => ({ path: filePath, action, reason })),
    blockingErrors: plan?.blockingErrors,
    status: plan?.status
  });
}

function blockedOutputs(reason) {
  return OUTPUT_NAMES.map((filePath) => ({ path: filePath, status: "BLOCKED", message: reason }));
}

function blockedResult(targetPath, reason, plan = null) {
  return {
    status: "BLOCKED",
    targetPath: typeof targetPath === "string" ? targetPath : null,
    projectType: plan?.detection?.projectType ?? null,
    outputs: blockedOutputs(reason),
    warnings: plan?.warnings ?? [],
    blockingErrors: [reason],
    plan
  };
}

function outputResult(filePath, status, message) {
  return { path: filePath, status, message };
}

function summarizeStatus(outputs) {
  const statuses = outputs.map((item) => item.status);
  const created = statuses.filter((status) => status === "CREATED").length;
  const skipped = statuses.filter((status) => status === "SKIPPED").length;
  const completed = created + skipped;
  if (completed === outputs.length) return created ? "SUCCEEDED" : "NO_CHANGES";
  if (completed > 0) return "PARTIAL";
  if (statuses.includes("FAILED")) return "FAILED";
  return "BLOCKED";
}

async function inspectOutputBeforeCreate(targetPath, filePlan, content) {
  const filePath = path.join(targetPath, filePlan.path);
  let current;
  try {
    current = await lstatOrMissing(filePath);
  } catch (error) {
    return outputResult(filePlan.path, "FAILED", `Could not recheck output path (${error.code || error.name}).`);
  }

  if (filePlan.action === "SKIP_EXISTING") {
    if (current?.isFile() && !current.isSymbolicLink()) {
      return outputResult(filePlan.path, "SKIPPED", "Existing regular file was preserved.");
    }
    return outputResult(filePlan.path, "BLOCKED", "Output changed after review; create a fresh plan before applying.");
  }

  if (filePlan.action !== "CREATE") {
    return outputResult(filePlan.path, "BLOCKED", "Fresh plan does not authorize creation of this output.");
  }
  if (current) {
    if (current.isFile() && !current.isSymbolicLink()) {
      return outputResult(filePlan.path, "SKIPPED", "A regular file appeared after planning and was preserved.");
    }
    return outputResult(filePlan.path, "BLOCKED", "Output path is occupied by an unsafe filesystem object.");
  }

  try {
    await writeFile(filePath, content, { encoding: "utf8", flag: "wx" });
    return outputResult(filePlan.path, "CREATED", "File was created exclusively.");
  } catch (error) {
    if (error.code === "EEXIST") {
      try {
        const appeared = await lstatOrMissing(filePath);
        if (appeared?.isFile() && !appeared.isSymbolicLink()) {
          return outputResult(filePlan.path, "SKIPPED", "A regular file won the exclusive-create race and was preserved.");
        }
        return outputResult(filePlan.path, "BLOCKED", "An unsafe filesystem object appeared during exclusive creation.");
      } catch (recheckError) {
        return outputResult(filePlan.path, "FAILED", `Exclusive creation collided and recheck failed (${recheckError.code || recheckError.name}).`);
      }
    }
    return outputResult(filePlan.path, "FAILED", `Exclusive creation failed (${error.code || error.name}); no rollback was attempted.`);
  }
}

/**
 * Applies only a reviewed Step 2 plan after exact confirmation. Creation uses
 * exclusive wx opens; successful files are never rolled back after later errors.
 */
export async function applyBootstrap({
  targetPath,
  reviewedPlan,
  confirmation,
  genericMode = false,
  resolutionConfirmed = false,
  resolvedProjectType = null
} = {}) {
  if (confirmation !== true) {
    return blockedResult(targetPath, "Explicit confirmation: true is required before applying.");
  }
  if (typeof targetPath !== "string" || targetPath.trim() === "") {
    return blockedResult(targetPath, "An explicit existing target directory is required.");
  }
  if (!reviewedPlan || typeof reviewedPlan !== "object" || Array.isArray(reviewedPlan)) {
    return blockedResult(targetPath, "A reviewed Step 2 plan is required before applying.");
  }

  let freshPlan;
  try {
    // Re-run immediately before any template resolution or output creation.
    freshPlan = await planBootstrap(targetPath);
  } catch (error) {
    return blockedResult(targetPath, `Fresh planning failed (${error.code || error.name}).`);
  }
  if (planIdentity(reviewedPlan) !== planIdentity(freshPlan)) {
    return blockedResult(targetPath, "The target state changed since review; obtain a fresh plan and confirmation.", freshPlan);
  }
  if (freshPlan.status === "BLOCKED" || freshPlan.blockingErrors.length > 0) {
    return blockedResult(targetPath, "Fresh plan is blocked; no files were applied.", freshPlan);
  }

  let resolved;
  try {
    resolved = await resolveTemplates({
      projectName: freshPlan.projectName,
      detection: freshPlan.detection,
      genericMode,
      resolutionConfirmed,
      resolvedProjectType
    });
  } catch (error) {
    return blockedResult(targetPath, `Template resolution requires review or failed: ${error.message}`, freshPlan);
  }

  if (JSON.stringify(Object.keys(resolved.files)) !== JSON.stringify(OUTPUT_NAMES)) {
    return blockedResult(targetPath, "Template resolver did not return exactly the approved output files.", freshPlan);
  }

  const filePlans = new Map(freshPlan.plannedFiles.map((item) => [item.path, item]));
  const outputs = [];
  const blockingErrors = [];
  for (const filePath of OUTPUT_NAMES) {
    const filePlan = filePlans.get(filePath);
    if (!filePlan) {
      const message = `Fresh plan omitted the approved output ${filePath}.`;
      outputs.push(outputResult(filePath, "BLOCKED", message));
      blockingErrors.push(message);
      continue;
    }
    const outcome = await inspectOutputBeforeCreate(freshPlan.resolvedTargetPath, filePlan, resolved.files[filePath]);
    outputs.push(outcome);
    if (outcome.status === "BLOCKED" || outcome.status === "FAILED") blockingErrors.push(`${filePath}: ${outcome.message}`);
  }

  const status = summarizeStatus(outputs);
  return {
    status,
    targetPath,
    projectType: resolved.projectType,
    resolution: resolved.resolution,
    outputs,
    warnings: freshPlan.warnings,
    blockingErrors,
    plan: freshPlan
  };
}
