import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertValidApprovalRecordCoverage } from "../skill-engine/src/approval-record.mjs";
import {
  inspectRepositoryPath,
  listRepositoryDirectoryEntries,
  normalizeRepositoryRelativePath
} from "../skill-engine/src/repository-path.mjs";
import { DISTRIBUTION_MANIFEST_PATH } from "../skill-engine/src/release-evidence.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];

async function readJson(relativePath) {
  const { absolutePath, info } = await inspectRepositoryPath(root, relativePath);
  if (!info.isFile()) throw new Error(`${relativePath} is not a regular file.`);
  return JSON.parse(await readFile(absolutePath, "utf8"));
}

async function exists(relativePath) {
  try {
    const { info } = await inspectRepositoryPath(root, relativePath);
    if (!info.isFile() && !info.isDirectory()) return false;
    return true;
  } catch (error) {
    if (error.code !== "ENOENT") errors.push(`${relativePath}: ${error.message}`);
    return false;
  }
}

export async function inspectDiscoveryEntries(repositoryRoot, relativeDirectory) {
  const found = [];
  const inspectionErrors = [];
  let entries;
  try {
    entries = await listRepositoryDirectoryEntries(repositoryRoot, relativeDirectory);
  } catch (error) {
    inspectionErrors.push(`${relativeDirectory}: cannot inspect discovery root: ${error.message}`);
    return { skillDirectories: found, errors: inspectionErrors };
  }
  for (const entry of entries) {
    if (entry.type === "symlink") {
      inspectionErrors.push(`${entry.relativePath}: symbolic links are not allowed in a host discovery root.`);
      continue;
    }
    if (entry.type === "file") continue;
    if (entry.type !== "directory") {
      inspectionErrors.push(`${entry.relativePath}: unsupported filesystem entry in a host discovery root.`);
      continue;
    }
    try {
      const { info } = await inspectRepositoryPath(
        repositoryRoot,
        path.posix.join(entry.relativePath, "SKILL.md")
      );
      if (info.isFile()) found.push(entry.relativePath);
    } catch (error) {
      if (error.code !== "ENOENT") inspectionErrors.push(`${entry.relativePath}/SKILL.md: ${error.message}`);
    }
  }
  return { skillDirectories: found, errors: inspectionErrors };
}

async function findSkillDirectories(relativeDirectory) {
  const inspected = await inspectDiscoveryEntries(root, relativeDirectory);
  errors.push(...inspected.errors);
  return inspected.skillDirectories;
}

async function findRegularFiles(relativeDirectory) {
  const { absolutePath: absolute, info } = await inspectRepositoryPath(root, relativeDirectory);
  if (!info.isDirectory()) throw new Error(`${relativeDirectory} is not a regular directory.`);
  const entries = await readdir(absolute, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const child = path.posix.join(relativeDirectory, entry.name);
    try {
      normalizeRepositoryRelativePath(child);
    } catch (error) {
      errors.push(`${child}: ${error.message}`);
      continue;
    }
    if (entry.isDirectory()) files.push(...await findRegularFiles(child));
    else {
      try {
        const childPath = await inspectRepositoryPath(root, child);
        if (entry.isFile() && childPath.info.isFile()) files.push(child);
        else errors.push(`${child}: skill mirrors must contain only regular files and directories.`);
      } catch (error) {
        errors.push(`${child}: ${error.message}`);
      }
    }
  }
  return files.sort();
}

async function contentHash(relativeDirectory) {
  const files = (await findRegularFiles(relativeDirectory)).filter((file) => {
    const name = path.posix.basename(file);
    return name !== "skill.json" && name !== ".skill-engine-managed.json";
  });
  const hash = createHash("sha256");
  for (const file of files) {
    const relative = file.slice(relativeDirectory.length + 1);
    const name = Buffer.from(relative, "utf8");
    const { absolutePath, info } = await inspectRepositoryPath(root, file);
    if (!info.isFile()) throw new Error(`${file} is not a regular file.`);
    const content = Buffer.from((await readFile(absolutePath, "utf8"))
      .replace(/\r\n/g, "\n").replace(/\r/g, "\n"), "utf8");
    hash.update(String(name.byteLength));
    hash.update(":");
    hash.update(name);
    hash.update(String(content.byteLength));
    hash.update(":");
    hash.update(content);
  }
  return hash.digest("hex");
}

const manifest = await readJson("MANIFEST.json");
if (manifest.public_distribution_manifest !== DISTRIBUTION_MANIFEST_PATH) {
  errors.push(`MANIFEST.json public_distribution_manifest must be ${DISTRIBUTION_MANIFEST_PATH}.`);
}
const publicManifest = await readJson(DISTRIBUTION_MANIFEST_PATH);
const releaseIntegrity = await readJson("RELEASE-INTEGRITY-MANIFEST.json");
const publicFiles = Array.isArray(publicManifest.files)
  ? publicManifest.files.filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry))
  : [];
const releaseFiles = Array.isArray(releaseIntegrity.files)
  ? releaseIntegrity.files.filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry))
  : [];
if (!Array.isArray(publicManifest.files)) errors.push("Public distribution manifest files must be an array.");
if (!Array.isArray(releaseIntegrity.files)) errors.push("Release integrity files must be an array.");
if (Array.isArray(publicManifest.files) && publicFiles.length !== publicManifest.files.length) {
  errors.push("Public distribution manifest entries must be objects.");
}
if (Array.isArray(releaseIntegrity.files) && releaseFiles.length !== releaseIntegrity.files.length) {
  errors.push("Release integrity entries must be objects.");
}
const approvedPaths = Array.isArray(manifest.approved_agent_skills) ? manifest.approved_agent_skills : [];
const mirrorPaths = Array.isArray(manifest.copilot_skill_mirrors) ? manifest.copilot_skill_mirrors : [];
const approvalRecordPaths = Array.isArray(manifest.approved_agent_skills_records)
  ? manifest.approved_agent_skills_records
  : [];
if (!Array.isArray(manifest.approved_agent_skills)) errors.push("MANIFEST.json approved_agent_skills must be an array.");
if (!Array.isArray(manifest.copilot_skill_mirrors)) errors.push("MANIFEST.json copilot_skill_mirrors must be an array.");
if (!Array.isArray(manifest.approved_agent_skills_records)) {
  errors.push("MANIFEST.json approved_agent_skills_records must be an array.");
}
if (!Array.isArray(manifest.root_files)) errors.push("MANIFEST.json root_files must be an array.");
const expected = approvedPaths.map((skillPath) => {
  const match = typeof skillPath === "string"
    ? skillPath.match(/^\.agents\/skills\/([^/]+)\/SKILL\.md$/)
    : null;
  if (!match) errors.push(`Invalid approved Agent Skill path in MANIFEST.json: ${skillPath}`);
  return match?.[1];
}).filter(Boolean);
if (new Set(approvedPaths).size !== approvedPaths.length || new Set(expected).size !== expected.length) {
  errors.push("MANIFEST.json contains duplicate approved Agent Skill paths or IDs.");
}
if (mirrorPaths.length !== expected.length) errors.push(`MANIFEST.json must list one Copilot mirror for each of its ${expected.length} approved Agent Skills.`);
const expectedPaths = expected.map((name) => `.agents/skills/${name}/SKILL.md`);
const expectedMirrorPaths = expectedPaths.map((skillPath) =>
  skillPath.replace(".agents/skills/", ".github/skills/")
);
if (JSON.stringify([...approvedPaths].sort()) !== JSON.stringify([...expectedPaths].sort())) {
  errors.push("MANIFEST.json approved Agent Skill source paths are inconsistent with the standard layout.");
}
if (JSON.stringify([...mirrorPaths].sort()) !== JSON.stringify([...expectedMirrorPaths].sort())) {
  errors.push("MANIFEST.json Copilot mirror paths are inconsistent with the canonical skill paths.");
}
if (new Set(approvalRecordPaths).size !== approvalRecordPaths.length) {
  errors.push("MANIFEST.json contains duplicate approved Agent Skill record paths.");
}
for (const recordPath of approvalRecordPaths) {
  try {
    normalizeRepositoryRelativePath(recordPath);
  } catch (error) {
    errors.push(`Invalid approval record path ${recordPath}: ${error.message}`);
  }
}
if (approvalRecordPaths.some((recordPath) =>
  !Array.isArray(manifest.root_files) || !manifest.root_files.includes(recordPath))) {
  errors.push("Every approved Agent Skill record must also be registered in MANIFEST.json root_files.");
}
const approvalRecords = [];
for (const recordPath of approvalRecordPaths) {
  try {
    approvalRecords.push({
      path: recordPath,
      record: await readJson(recordPath)
    });
  } catch (error) {
    errors.push(`Cannot read registered approval record ${recordPath}: ${error.message}`);
  }
}
const expectedPublicRecords = approvalRecordPaths.map((recordPath) => path.posix.basename(recordPath));
if (!Array.isArray(publicManifest.approved_agent_skills_records) ||
    JSON.stringify(publicManifest.approved_agent_skills_records) !== JSON.stringify(expectedPublicRecords)) {
  errors.push("Public distribution approval-record list does not match MANIFEST.json.");
}
const expectedApprovalSkills = expected.map((name) => ({
  name,
  canonical_skill_file: `.agents/skills/${name}/SKILL.md`,
  copilot_mirror_path: `.github/skills/${name}/`,
  host_scope: "CODEX_AND_GITHUB_COPILOT"
}));
try {
  assertValidApprovalRecordCoverage(approvalRecords, expectedApprovalSkills);
} catch (error) {
  errors.push(error.message);
}
for (const { path: recordPath, record } of approvalRecords) {
  const recordMembers = Array.isArray(record?.skills) ? record.skills : record?.skill ? [record.skill] : [];
  for (const skill of recordMembers) {
    if (!skill || typeof skill !== "object" || !skill.content_sha256) continue;
    if (skill.content_hash_algorithm !== "sha256:length-framed-posix-relative-path-and-file-bytes" ||
        !skill.canonical_skill_file) {
      errors.push(`${skill.name || recordPath} content hash metadata is incomplete.`);
      continue;
    }
    try {
      const canonicalDirectory = path.posix.dirname(skill.canonical_skill_file);
      const { info } = await inspectRepositoryPath(root, canonicalDirectory);
      if (!info.isDirectory()) throw new Error(`${canonicalDirectory} is not a directory.`);
      const actualHash = await contentHash(canonicalDirectory);
      if (actualHash !== skill.content_sha256) {
        errors.push(`${skill.name} canonical content hash does not match ${recordPath}.`);
      }
    } catch (error) {
      errors.push(`${skill.name || recordPath} canonical content path is invalid: ${error.message}`);
    }
  }
  const distributionEntry = publicFiles.find((entry) => entry?.path === recordPath);
  if (!distributionEntry || distributionEntry.classification !== "OPTIONAL_PUBLIC_DOCUMENTATION") {
    errors.push(`${recordPath} must be registered as optional approval documentation in the public manifest.`);
  }
}
const newApprovalRecord = approvalRecords.find(({ record }) => record?.skill?.name === "read-only-change-review")?.record;
const codebaseMapApprovalRecord = approvalRecords.find(({ record }) => record?.skill?.name === "codebase-map-architecture-review")?.record;

for (const name of expected) {
  const skillPath = `.agents/skills/${name}/SKILL.md`;
  if (!await exists(skillPath)) {
    errors.push(`Missing approved skill: ${skillPath}`);
    continue;
  }
  if (!approvedPaths.includes(skillPath)) errors.push(`${skillPath} is missing from MANIFEST.json approved Agent Skills.`);

  const markdown = await readFile(path.join(root, skillPath), "utf8");
  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] || "";
  if (!/^name:\s*/m.test(frontmatter) || !/^description:\s*/m.test(frontmatter)) {
    errors.push(`${skillPath} has incomplete required frontmatter.`);
  }
  if (!/^license:\s*MIT\s*$/m.test(frontmatter)) errors.push(`${skillPath} must declare repository MIT license metadata.`);
  if (!/^  approval_status:\s*APPROVED\s*$/m.test(frontmatter)) {
    errors.push(`${skillPath} must declare approval_status: APPROVED.`);
  }
  if (!/^  host_scope:\s*CODEX_AND_GITHUB_COPILOT\s*$/m.test(frontmatter)) {
    errors.push(`${skillPath} must declare CODEX_AND_GITHUB_COPILOT host scope.`);
  }
  if (!/^  provenance:\s*\S.+$/m.test(frontmatter)) errors.push(`${skillPath} must declare provenance metadata.`);

  const publicEntries = publicFiles.filter((entry) =>
    entry.path === skillPath || entry.path.startsWith(`.agents/skills/${name}/`)
  );
  if (!publicEntries.length) errors.push(`${skillPath} is absent from the public distribution manifest.`);
  for (const entry of publicEntries) {
    if (entry.classification !== "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS") {
      errors.push(`${entry.path} must be classified APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS.`);
    }
  }
  const copilotPath = `.github/skills/${name}/SKILL.md`;
  const copilotEntries = publicFiles.filter((entry) =>
    entry.path === copilotPath || entry.path.startsWith(`.github/skills/${name}/`)
  );
  if (!copilotEntries.length) errors.push(`${copilotPath} is absent from the public distribution manifest.`);
  for (const entry of copilotEntries) {
    if (entry.classification !== "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS") {
      errors.push(`${entry.path} must be classified APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS.`);
    }
  }
}

const codexSkills = await findSkillDirectories(".agents/skills");
for (const name of expected) {
  if (!codexSkills.includes(`.agents/skills/${name}`)) {
    errors.push(`Codex repository discovery path is missing .agents/skills/${name}.`);
  }
}

const copilotSkills = await findSkillDirectories(".github/skills");
if (copilotSkills.length !== expected.length) {
  errors.push(`Copilot repository discovery must expose exactly ${expected.length} approved skill mirrors; found ${copilotSkills.length}.`);
}
for (const name of expected) {
  const sourceDirectory = `.agents/skills/${name}`;
  const copilotDirectory = `.github/skills/${name}`;
  const copilotSkillPath = `${copilotDirectory}/SKILL.md`;
  if (!copilotSkills.includes(copilotDirectory)) {
    errors.push(`Copilot repository discovery path is missing ${copilotDirectory}.`);
    continue;
  }
  if (!mirrorPaths.includes(copilotSkillPath)) {
    errors.push(`${copilotSkillPath} is missing from MANIFEST.json Copilot skill mirrors.`);
  }
  const sourceFiles = await findRegularFiles(sourceDirectory);
  const copilotFiles = await findRegularFiles(copilotDirectory);
  const sourceRelativeFiles = sourceFiles.map((file) => file.slice(sourceDirectory.length + 1));
  const copilotRelativeFiles = copilotFiles.map((file) => file.slice(copilotDirectory.length + 1));
  if (JSON.stringify(sourceRelativeFiles) !== JSON.stringify(copilotRelativeFiles)) {
    errors.push(`${copilotDirectory} does not have the same file set as ${sourceDirectory}.`);
    continue;
  }
  for (let index = 0; index < sourceFiles.length; index += 1) {
    const sourceContent = await readFile(path.join(root, sourceFiles[index]));
    const copilotContent = await readFile(path.join(root, copilotFiles[index]));
    if (!sourceContent.equals(copilotContent)) {
      errors.push(`${copilotFiles[index]} differs from its canonical source ${sourceFiles[index]}.`);
    }
  }
}

const manifestSkillPaths = new Set([
  ...(manifest.agent_skills || []),
  ...(manifest.approved_agent_skills || [])
]);
for (const skillDirectory of codexSkills) {
  const skillPath = `${skillDirectory}/SKILL.md`;
  if (!manifestSkillPaths.has(skillPath)) {
    errors.push(`Unclassified Agent Skill is discoverable by Codex: ${skillPath}`);
  }
}

const releasePaths = new Set(releaseFiles.map((entry) => entry?.path).filter((entry) => typeof entry === "string"));
const preservedSourcePaths = [
  "skill-library/skills/read-only-change-review/SKILL.md",
  "skill-library/skills/read-only-change-review/skill.json"
];
for (const skillPath of preservedSourcePaths) {
  const entry = publicFiles.find((file) => file?.path === skillPath);
  if (!entry || entry.classification !== "EXCLUDE_UNRELATED_OR_UNAPPROVED") {
    errors.push(`${skillPath} must remain explicitly excluded as the preserved internal source copy.`);
  }
  if (releasePaths.has(skillPath)) {
    errors.push(`${skillPath} must not appear in the public release inventory.`);
  }
}
const canonicalMetadata = JSON.parse(await readFile(
  path.join(root, ".agents/skills/read-only-change-review/skill.json"),
  "utf8"
));
if (canonicalMetadata.version !== newApprovalRecord?.skill?.version) {
  errors.push("Canonical skill metadata version does not match the new approval record.");
}
if (canonicalMetadata.content?.sha256 !== newApprovalRecord?.skill?.content_sha256) {
  errors.push("Canonical skill content hash does not match the new approval record.");
}
if (canonicalMetadata.approval?.status !== "approved" ||
    canonicalMetadata.approval?.record !== "06-audit/APPROVED-AGENT-SKILLS-20261208.json" ||
    JSON.stringify(canonicalMetadata.approval?.approvedHosts) !== JSON.stringify(["codex", "copilot"])) {
  errors.push("Canonical skill metadata does not match its recorded approval and host scope.");
}
if (newApprovalRecord?.skill?.canonical_skill_file !== ".agents/skills/read-only-change-review/SKILL.md" ||
    newApprovalRecord?.skill?.copilot_mirror_path !== ".github/skills/read-only-change-review/") {
  errors.push("New skill approval record does not identify the canonical and Copilot paths.");
}
const codebaseMapMetadata = JSON.parse(await readFile(
  path.join(root, ".agents/skills/codebase-map-architecture-review/skill.json"),
  "utf8"
));
if (codebaseMapMetadata.version !== codebaseMapApprovalRecord?.skill?.version ||
    codebaseMapMetadata.content?.sha256 !== codebaseMapApprovalRecord?.skill?.content_sha256 ||
    codebaseMapMetadata.approval?.status !== "approved" ||
    codebaseMapMetadata.approval?.record !== "06-audit/APPROVED-AGENT-SKILLS-20261208-CODEBASE-MAP-REVIEW.json" ||
    JSON.stringify(codebaseMapMetadata.approval?.approvedHosts) !== JSON.stringify(["codex", "copilot"])) {
  errors.push("Codebase Map review Skill metadata does not match its approval record and content hash.");
}
if (codebaseMapApprovalRecord?.skill?.canonical_skill_file !== ".agents/skills/codebase-map-architecture-review/SKILL.md" ||
    codebaseMapApprovalRecord?.skill?.copilot_mirror_path !== ".github/skills/codebase-map-architecture-review/") {
  errors.push("Codebase Map review Skill approval record does not identify the canonical and Copilot paths.");
}
for (const hostPath of [
  ".claude/skills/read-only-change-review/SKILL.md",
  ".claude/skills/codebase-map-architecture-review/SKILL.md"
]) {
  if (await exists(hostPath)) errors.push(`Skill is present on an unapproved host path: ${hostPath}.`);
}

for (const entry of publicFiles) {
  if (entry.classification === "NEEDS_OWNER_REVIEW" && releasePaths.has(entry.path)) {
    errors.push(`${entry.path} is classified NEEDS_OWNER_REVIEW but appears in the public release inventory.`);
  }
}

if (errors.length) {
  console.error(`Agent Skill discovery validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Agent Skill discovery validation passed: ${expected.length} approved Codex/Copilot skills; canonical sources and Copilot mirrors match. Live host discovery remains unverified.`);
}
