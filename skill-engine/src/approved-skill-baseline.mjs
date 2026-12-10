import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { expectedApprovedSkillsFromManifest } from "./approval-record.mjs";
import { inspectRepositoryPath, normalizeRepositoryRelativePath } from "./repository-path.mjs";

const BASELINE_PATH = new URL("./approved-skill-baseline.json", import.meta.url);
const NEWLY_APPROVED_SKILL = "interactive-3d-web-engineering";

function stableTextHash(bytes, relativePath) {
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) {
    throw new Error(`Approved skill baseline file is not valid UTF-8: ${relativePath}`);
  }
  return createHash("sha256").update(text.replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

async function listPackageFiles(root, directory) {
  const files = [];
  const walk = async (relativeDirectory) => {
    const absoluteDirectory = path.join(root, ...relativeDirectory.split("/"));
    const entries = await readdir(absoluteDirectory, { withFileTypes: true });
    for (const entry of entries.sort((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const relativePath = `${relativeDirectory}/${entry.name}`;
      normalizeRepositoryRelativePath(relativePath);
      if (entry.isSymbolicLink()) {
        throw new Error(`Approved skill baseline cannot contain symbolic links: ${relativePath}`);
      }
      if (entry.isDirectory()) await walk(relativePath);
      else if (entry.isFile()) files.push(relativePath.slice(directory.length + 1));
      else throw new Error(`Approved skill baseline contains a non-regular entry: ${relativePath}`);
    }
  };
  await walk(directory);
  return files.sort();
}

async function assertPackageMatchesBaseline(root, directory, baselineFiles) {
  const expectedPaths = baselineFiles.map((entry) => entry.path);
  if (new Set(expectedPaths).size !== expectedPaths.length || !expectedPaths.includes("SKILL.md")) {
    throw new Error(`Approved skill baseline has duplicate files or no SKILL.md: ${directory}`);
  }
  for (const relativePath of expectedPaths) normalizeRepositoryRelativePath(relativePath);

  const actualPaths = await listPackageFiles(root, directory);
  if (JSON.stringify(actualPaths) !== JSON.stringify([...expectedPaths].sort())) {
    throw new Error(`Approved skill package file set changed from its baseline: ${directory}`);
  }

  const hashes = new Map(baselineFiles.map((entry) => [entry.path, entry.sha256]));
  for (const relativePath of expectedPaths) {
    const file = `${directory}/${relativePath}`;
    const { absolutePath, info } = await inspectRepositoryPath(root, file);
    if (!info.isFile()) throw new Error(`Approved skill baseline path is not a regular file: ${file}`);
    const digest = stableTextHash(await readFile(absolutePath), file);
    if (digest !== hashes.get(relativePath)) {
      throw new Error(`Approved skill file changed from its baseline: ${file}`);
    }
  }
}

async function assertMirrorMatchesCanonical(root, canonicalDirectory, mirrorDirectory, baselineFiles) {
  for (const { path: relativePath } of baselineFiles) {
    const canonicalPath = `${canonicalDirectory}/${relativePath}`;
    const mirrorPath = `${mirrorDirectory}/${relativePath}`;
    const canonical = await inspectRepositoryPath(root, canonicalPath);
    const mirror = await inspectRepositoryPath(root, mirrorPath);
    if (!canonical.info.isFile() || !mirror.info.isFile() ||
        !(await readFile(canonical.absolutePath)).equals(await readFile(mirror.absolutePath))) {
      throw new Error(`Approved skill host mirrors differ: ${canonicalPath} and ${mirrorPath}`);
    }
  }
}

export async function readApprovedSkillBaseline() {
  const baseline = JSON.parse(await readFile(BASELINE_PATH, "utf8"));
  if (!baseline || baseline.schema_version !== 1 ||
      !/^[a-f0-9]{40,64}$/.test(baseline.baseline_revision || "") ||
      !Array.isArray(baseline.baseline_agent_skills) ||
      !Array.isArray(baseline.baseline_agent_skill_files) ||
      !Array.isArray(baseline.approved_skills)) {
    throw new Error("Approved Agent Skill baseline is malformed or unsupported.");
  }
  return baseline;
}

export async function assertApprovedSkillBaseline(root, manifest, suppliedBaseline) {
  const baseline = suppliedBaseline || await readApprovedSkillBaseline();
  const baselinePaths = baseline.baseline_agent_skills;
  const registeredBaseline = manifest?.agent_skills;
  if (!Array.isArray(registeredBaseline) ||
      JSON.stringify([...registeredBaseline].sort()) !== JSON.stringify([...baselinePaths].sort())) {
    throw new Error("Baseline Agent Skill registrations changed from the immutable approved baseline.");
  }

  const expectedBaselineFiles = baseline.baseline_agent_skill_files;
  if (expectedBaselineFiles.some((entry) =>
    !entry || typeof entry.path !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256 || "")) ||
      new Set(expectedBaselineFiles.map((entry) => entry.path)).size !== expectedBaselineFiles.length) {
    throw new Error("Baseline Agent Skill file hashes are malformed.");
  }
  if (JSON.stringify(expectedBaselineFiles.map((entry) => entry.path).sort()) !==
      JSON.stringify([...baselinePaths].sort())) {
    throw new Error("Baseline Agent Skill file hashes do not exactly cover registrations.");
  }
  for (const entry of expectedBaselineFiles) {
    const { absolutePath, info } = await inspectRepositoryPath(root, entry.path);
    if (!info.isFile() || stableTextHash(await readFile(absolutePath), entry.path) !== entry.sha256) {
      throw new Error(`Baseline Agent Skill file changed: ${entry.path}`);
    }
  }

  const baselineSkills = baseline.approved_skills;
  const baselineNames = baselineSkills.map((entry) => entry?.name);
  if (baselineNames.some((name) => typeof name !== "string") ||
      new Set(baselineNames).size !== baselineNames.length) {
    throw new Error("Approved Agent Skill package baseline has invalid or duplicate identifiers.");
  }
  const expectedNames = [...baselineNames, NEWLY_APPROVED_SKILL].sort();
  const currentSkills = expectedApprovedSkillsFromManifest(manifest);
  if (JSON.stringify(currentSkills.map(({ name }) => name).sort()) !== JSON.stringify(expectedNames)) {
    throw new Error("Only the existing approved skills and interactive-3d-web-engineering may be registered.");
  }

  for (const entry of baselineSkills) {
    const canonicalDirectory = `.agents/skills/${entry.name}`;
    const mirrorDirectory = `.github/skills/${entry.name}`;
    if (entry.canonical_directory !== canonicalDirectory ||
        entry.copilot_directory !== mirrorDirectory ||
        !Array.isArray(entry.files) || entry.files.length === 0) {
      throw new Error(`Approved skill baseline paths are invalid: ${entry.name}`);
    }
    await assertPackageMatchesBaseline(root, canonicalDirectory, entry.files);
    await assertPackageMatchesBaseline(root, mirrorDirectory, entry.files);
    await assertMirrorMatchesCanonical(root, canonicalDirectory, mirrorDirectory, entry.files);
  }
}
