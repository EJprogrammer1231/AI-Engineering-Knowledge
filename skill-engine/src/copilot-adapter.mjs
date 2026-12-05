import { randomUUID } from "node:crypto";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import path from "node:path";
import {
  computeSkillContentHash,
  listSkillContentFiles,
  repositoryRoot,
  resolveSkillDirectory,
  resolveWithinRoot,
  validateSkillDirectory
} from "./skill-package.mjs";

const MANAGED_MARKER = ".skill-engine-managed.json";
const MANAGED_BY = "ai-skills-skill-engine";
const ALTERNATE_DISCOVERY_ROOTS = [".agents/skills", ".claude/skills"];

function assertRegularDirectory(directory, label) {
  return lstat(directory).then((info) => {
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw new Error(`${label} must be a regular directory.`);
    }
  });
}

async function lstatOrNull(target) {
  try {
    return await lstat(target);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function existingTarget(root, relativePath) {
  const resolvedRoot = path.resolve(root);
  let current = resolvedRoot;
  const parts = relativePath.split(/[\\/]/);

  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    const info = await lstatOrNull(current);
    if (!info) return null;
    if (info.isSymbolicLink()) {
      throw new Error(`Refusing a symbolic link in the Copilot output path: ${current}`);
    }
    if (index < parts.length - 1 && !info.isDirectory()) {
      throw new Error(`A non-directory blocks the Copilot output path: ${current}`);
    }
  }

  if (!((await lstat(current)).isDirectory())) {
    throw new Error(`The Copilot skill destination is not a directory: ${current}`);
  }
  return current;
}

async function assertNoAlternateCopy(workspaceRoot, skillId) {
  for (const discoveryRoot of ALTERNATE_DISCOVERY_ROOTS) {
    const relativePath = `${discoveryRoot}/${skillId}`;
    if (await existingTarget(workspaceRoot, relativePath)) {
      throw new Error(
        `A skill with ID "${skillId}" already exists at ${relativePath}; refusing a potentially duplicated host-discovery copy.`
      );
    }
  }
}

async function ensureOutputParent(workspaceRoot, skillId) {
  let current = path.resolve(workspaceRoot);
  for (const segment of [".github", "skills"]) {
    current = path.join(current, segment);
    const info = await lstatOrNull(current);
    if (info) {
      if (info.isSymbolicLink() || !info.isDirectory()) {
        throw new Error(`Unsafe Copilot output parent: ${current}`);
      }
    } else {
      await mkdir(current);
    }
  }
  return path.join(current, skillId);
}

async function readManagedOutput(target, skillId) {
  const markerPath = path.join(target, MANAGED_MARKER);
  const markerInfo = await lstatOrNull(markerPath);
  if (!markerInfo || markerInfo.isSymbolicLink() || !markerInfo.isFile()) {
    throw new Error(`Refusing to overwrite an unmanaged Copilot skill at ${target}.`);
  }

  let marker;
  try {
    marker = JSON.parse(await readFile(markerPath, "utf8"));
  } catch (error) {
    throw new Error(`Refusing to overwrite an invalid managed-output marker at ${target}: ${error.message}`);
  }

  if (marker.managedBy !== MANAGED_BY ||
      marker.formatVersion !== 1 ||
      marker.sourceId !== skillId ||
      typeof marker.sourceVersion !== "string" ||
      !/^[a-f0-9]{64}$/.test(marker.sourceContentHash || "")) {
    throw new Error(`Refusing to overwrite an unrecognized managed Copilot skill at ${target}.`);
  }

  const actualHash = await computeSkillContentHash(target);
  if (actualHash !== marker.sourceContentHash) {
    throw new Error(`Managed Copilot skill content changed outside the engine; preserving ${target}.`);
  }
  return marker;
}

function validatePilotMetadata(metadata) {
  if (metadata.approval.status !== "proposed" ||
      metadata.approval.scope !== "none" ||
      metadata.approval.approvedHosts.length !== 0 ||
      metadata.lifecycleStatus !== "proposed" ||
      metadata.riskClassification !== "low") {
    throw new Error("Copilot pilot packaging is restricted to low-risk, unapproved proposed skills.");
  }
  if (metadata.compatibility.copilot.status === "unsupported") {
    throw new Error("The skill is declared unsupported for Copilot.");
  }
}

export async function generateCopilotPackage({
  skillId,
  workspaceRoot,
  libraryRoot = path.join(repositoryRoot, "skill-library", "skills")
}) {
  if (typeof skillId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skillId)) {
    throw new Error("A valid canonical skill ID is required.");
  }
  if (typeof workspaceRoot !== "string" || !path.isAbsolute(workspaceRoot)) {
    throw new Error("An absolute isolated workspace root is required.");
  }

  const sourceDirectory = await resolveSkillDirectory(libraryRoot, skillId);
  const validation = await validateSkillDirectory(sourceDirectory);
  if (!validation.valid) {
    throw new Error(`Canonical skill is invalid: ${validation.errors.map((entry) => entry.message).join("; ")}`);
  }
  validatePilotMetadata(validation.metadata);

  const sourceFiles = await listSkillContentFiles(sourceDirectory);
  if (sourceFiles.some((file) => file.relativePath === MANAGED_MARKER)) {
    throw new Error(`Canonical skills cannot contain the reserved ${MANAGED_MARKER} file.`);
  }
  const sourceHash = await computeSkillContentHash(sourceDirectory);

  await assertRegularDirectory(workspaceRoot, "Workspace root");
  await assertNoAlternateCopy(workspaceRoot, skillId);

  const outputRelativePath = `.github/skills/${skillId}`;
  const targetBeforeCreate = await existingTarget(workspaceRoot, outputRelativePath);
  const existingMarker = targetBeforeCreate
    ? await readManagedOutput(targetBeforeCreate, skillId)
    : null;

  if (existingMarker &&
      existingMarker.sourceVersion === validation.metadata.version &&
      existingMarker.sourceContentHash === sourceHash) {
    return {
      action: "already-current",
      changed: false,
      sourceId: skillId,
      sourceVersion: validation.metadata.version,
      sourceContentHash: sourceHash,
      target: outputRelativePath,
      transformation: "none"
    };
  }

  const target = await ensureOutputParent(workspaceRoot, skillId);
  if (targetBeforeCreate && target !== targetBeforeCreate) {
    throw new Error("Copilot destination changed during packaging; no output was written.");
  }
  const parent = path.dirname(target);
  const stagingDirectory = await mkdtemp(path.join(parent, `.${skillId}.stage-`));
  const marker = {
    formatVersion: 1,
    managedBy: MANAGED_BY,
    sourceId: skillId,
    sourceVersion: validation.metadata.version,
    sourceContentHash: sourceHash
  };
  let stagingExists = true;
  let backupPath = null;

  try {
    for (const file of sourceFiles) {
      const stagedFile = resolveWithinRoot(stagingDirectory, file.relativePath);
      await mkdir(path.dirname(stagedFile), { recursive: true });
      await copyFile(file.absolutePath, stagedFile);
    }
    await writeFile(
      path.join(stagingDirectory, MANAGED_MARKER),
      `${JSON.stringify(marker, null, 2)}\n`,
      "utf8"
    );

    const stagedHash = await computeSkillContentHash(stagingDirectory);
    if (stagedHash !== sourceHash) {
      throw new Error(`Generated package hash mismatch: canonical ${sourceHash}, output ${stagedHash}.`);
    }

    const targetBeforeCommit = await existingTarget(workspaceRoot, outputRelativePath);
    if (targetBeforeCreate) {
      if (targetBeforeCommit !== targetBeforeCreate) {
        throw new Error("Copilot destination changed during packaging; no output was written.");
      }
      const currentMarker = await readManagedOutput(targetBeforeCommit, skillId);
      if (currentMarker.sourceVersion !== existingMarker.sourceVersion ||
          currentMarker.sourceContentHash !== existingMarker.sourceContentHash) {
        throw new Error("Managed Copilot destination changed during packaging; preserving the current output.");
      }
    } else if (targetBeforeCommit) {
      throw new Error("Copilot destination appeared during packaging; preserving the existing output.");
    }

    if (targetBeforeCreate) {
      backupPath = path.join(path.dirname(parent), `.${skillId}.backup-${randomUUID()}`);
      await rename(target, backupPath);
    }
    try {
      await rename(stagingDirectory, target);
      stagingExists = false;
    } catch (error) {
      if (backupPath) {
        try {
          await rename(backupPath, target);
          backupPath = null;
        } catch (restoreError) {
          throw new AggregateError(
            [error, restoreError],
            `Copilot package replacement failed and the prior package remains at ${backupPath}.`
          );
        }
      }
      throw error;
    }

    if (backupPath) {
      await rm(backupPath, { recursive: true });
      backupPath = null;
    }
  } finally {
    if (stagingExists) await rm(stagingDirectory, { recursive: true, force: true });
  }

  return {
    action: targetBeforeCreate ? "updated" : "created",
    changed: true,
    sourceId: skillId,
    sourceVersion: validation.metadata.version,
    sourceContentHash: sourceHash,
    target: outputRelativePath,
    transformation: "none"
  };
}
