import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];

async function exists(relativePath) {
  try {
    await access(path.join(root, relativePath));
    return true;
  } catch {
    return false;
  }
}

async function findSkillDirectories(relativeDirectory) {
  const absolute = path.join(root, relativeDirectory);
  const found = [];
  let entries;
  try {
    entries = await readdir(absolute, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const relative = path.posix.join(relativeDirectory, entry.name);
    if (await exists(path.posix.join(relative, "SKILL.md"))) found.push(relative);
  }
  return found;
}

async function findRegularFiles(relativeDirectory) {
  const absolute = path.join(root, relativeDirectory);
  const entries = await readdir(absolute, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const child = path.posix.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) files.push(...await findRegularFiles(child));
    else if (entry.isFile()) files.push(child);
    else errors.push(`${child}: skill mirrors must contain only regular files and directories.`);
  }
  return files.sort();
}

const manifest = JSON.parse(await readFile(path.join(root, "MANIFEST.json"), "utf8"));
const publicManifest = JSON.parse(await readFile(path.join(root, manifest.public_distribution_manifest), "utf8"));
const releaseIntegrity = JSON.parse(await readFile(path.join(root, "RELEASE-INTEGRITY-MANIFEST.json"), "utf8"));
const approvalRecord = JSON.parse(await readFile(
  path.join(root, "06-audit/APPROVED-AGENT-SKILLS-20261206.json"),
  "utf8"
));
const newApprovalRecord = JSON.parse(await readFile(
  path.join(root, "06-audit/APPROVED-AGENT-SKILLS-20261208.json"),
  "utf8"
));
const codebaseMapApprovalRecord = JSON.parse(await readFile(
  path.join(root, "06-audit/APPROVED-AGENT-SKILLS-20261208-CODEBASE-MAP-REVIEW.json"),
  "utf8"
));


const historicallyApproved = [
  "project-evidence-documentation",
  "web-color-system",
  "web-content-clarity",
  "web-responsive-design",
  "web-typography",
  "verified-engineering-workflow"
];
const expected = [...historicallyApproved, "read-only-change-review", "codebase-map-architecture-review"];
const expectedApprovalRecords = [
  "APPROVED-AGENT-SKILLS-20261206.json",
  "APPROVED-AGENT-SKILLS-20261208.json",
  "APPROVED-AGENT-SKILLS-20261208-CODEBASE-MAP-REVIEW.json"
];
const approvedPaths = manifest.approved_agent_skills || [];
const mirrorPaths = manifest.copilot_skill_mirrors || [];
if (approvedPaths.length !== expected.length) errors.push(`MANIFEST.json must list exactly ${expected.length} approved Agent Skill sources.`);
if (mirrorPaths.length !== expected.length) errors.push(`MANIFEST.json must list exactly ${expected.length} Copilot skill mirrors.`);
const expectedPaths = expected.map((name) => `.agents/skills/${name}/SKILL.md`);
const expectedMirrorPaths = expectedPaths.map((skillPath) =>
  skillPath.replace(".agents/skills/", ".github/skills/")
);
if (JSON.stringify([...approvedPaths].sort()) !== JSON.stringify([...expectedPaths].sort())) {
  errors.push(`MANIFEST.json approved Agent Skill sources do not match the ${expected.length} approved skills.`);
}
if (JSON.stringify([...mirrorPaths].sort()) !== JSON.stringify([...expectedMirrorPaths].sort())) {
  errors.push(`MANIFEST.json Copilot mirrors do not match the ${expected.length} approved skills.`);
}
if (approvalRecord.status !== "OWNER_APPROVAL_RESOLVED") errors.push("Approval record status must be OWNER_APPROVAL_RESOLVED.");
if (approvalRecord.approved_host_scope !== "CODEX_AND_GITHUB_COPILOT") {
  errors.push("Approval record host scope must be CODEX_AND_GITHUB_COPILOT.");
}
if (approvalRecord.skills.length !== historicallyApproved.length) errors.push("Historical approval record must retain exactly six skills.");
if (newApprovalRecord.status !== "OWNER_APPROVAL_RESOLVED") {
  errors.push("New skill approval record status must be OWNER_APPROVAL_RESOLVED.");
}
if (newApprovalRecord.approved_host_scope !== "CODEX_AND_GITHUB_COPILOT") {
  errors.push("New skill approval record host scope must be CODEX_AND_GITHUB_COPILOT.");
}
if (newApprovalRecord.skill?.name !== "read-only-change-review" || newApprovalRecord.skill?.version !== "1.0.0") {
  errors.push("New skill approval record must identify read-only-change-review version 1.0.0.");
}
if (newApprovalRecord.skill?.approval_status !== "APPROVED" ||
    newApprovalRecord.skill?.host_scope !== "CODEX_AND_GITHUB_COPILOT") {
  errors.push("New skill approval record must retain APPROVED status and the authorized Codex/Copilot scope.");
}
if (codebaseMapApprovalRecord.status !== "OWNER_APPROVAL_RESOLVED" ||
    codebaseMapApprovalRecord.approved_host_scope !== "CODEX_AND_GITHUB_COPILOT") {
  errors.push("Codebase Map review Skill approval record must resolve owner approval for the established Codex/Copilot scope.");
}
if (JSON.stringify(publicManifest.approved_agent_skills_records) !== JSON.stringify(expectedApprovalRecords)) {
  errors.push("Public distribution manifest must list the historical and separate approved-skill records.");
}
if (codebaseMapApprovalRecord.skill?.name !== "codebase-map-architecture-review" ||
    codebaseMapApprovalRecord.skill?.version !== "1.0.0" ||
    codebaseMapApprovalRecord.skill?.approval_status !== "APPROVED" ||
    codebaseMapApprovalRecord.skill?.host_scope !== "CODEX_AND_GITHUB_COPILOT") {
  errors.push("Codebase Map review Skill approval record must identify approved version 1.0.0.");
}
if (!codebaseMapApprovalRecord.architecture_decision_effect?.includes("does not approve D1")) {
  errors.push("Codebase Map review Skill approval record must preserve the pending architecture gates.");
}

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

  const publicEntries = publicManifest.files.filter((entry) =>
    entry.path === skillPath || entry.path.startsWith(`.agents/skills/${name}/`)
  );
  if (!publicEntries.length) errors.push(`${skillPath} is absent from the public distribution manifest.`);
  for (const entry of publicEntries) {
    if (entry.classification !== "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS") {
      errors.push(`${entry.path} must be classified APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS.`);
    }
  }
  const copilotPath = `.github/skills/${name}/SKILL.md`;
  const copilotEntries = publicManifest.files.filter((entry) =>
    entry.path === copilotPath || entry.path.startsWith(`.github/skills/${name}/`)
  );
  if (!copilotEntries.length) errors.push(`${copilotPath} is absent from the public distribution manifest.`);
  for (const entry of copilotEntries) {
    if (entry.classification !== "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS") {
      errors.push(`${entry.path} must be classified APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS.`);
    }
  }
}

for (const skill of approvalRecord.skills) {
  if (!historicallyApproved.includes(skill.name)) errors.push(`Unexpected skill in historical approval record: ${skill.name}`);
  if (skill.approval_status !== "APPROVED") errors.push(`${skill.name} approval status is not APPROVED.`);
  if (skill.host_scope !== "CODEX_AND_GITHUB_COPILOT") {
    errors.push(`${skill.name} host scope is not CODEX_AND_GITHUB_COPILOT.`);
  }
  if (!skill.provenance || !skill.license) errors.push(`${skill.name} must record provenance and license evidence.`);
  if (!await exists(skill.provenance) &&
      !skill.provenance.includes("LICENSE") &&
      !skill.provenance.includes("06-audit")) {
    errors.push(`${skill.name} provenance record is missing or unresolved.`);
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

const releasePaths = new Set(releaseIntegrity.files.map((entry) => entry.path));
const preservedSourcePaths = [
  "skill-library/skills/read-only-change-review/SKILL.md",
  "skill-library/skills/read-only-change-review/skill.json"
];
for (const skillPath of preservedSourcePaths) {
  const entry = publicManifest.files.find((file) => file.path === skillPath);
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
if (canonicalMetadata.version !== newApprovalRecord.skill?.version) {
  errors.push("Canonical skill metadata version does not match the new approval record.");
}
if (canonicalMetadata.content?.sha256 !== newApprovalRecord.skill?.content_sha256) {
  errors.push("Canonical skill content hash does not match the new approval record.");
}
if (canonicalMetadata.approval?.status !== "approved" ||
    canonicalMetadata.approval?.record !== "06-audit/APPROVED-AGENT-SKILLS-20261208.json" ||
    JSON.stringify(canonicalMetadata.approval?.approvedHosts) !== JSON.stringify(["codex", "copilot"])) {
  errors.push("Canonical skill metadata does not match its recorded approval and host scope.");
}
if (newApprovalRecord.skill?.canonical_skill_file !== ".agents/skills/read-only-change-review/SKILL.md" ||
    newApprovalRecord.skill?.copilot_mirror_path !== ".github/skills/read-only-change-review/") {
  errors.push("New skill approval record does not identify the canonical and Copilot paths.");
}
const codebaseMapMetadata = JSON.parse(await readFile(
  path.join(root, ".agents/skills/codebase-map-architecture-review/skill.json"),
  "utf8"
));
if (codebaseMapMetadata.version !== codebaseMapApprovalRecord.skill?.version ||
    codebaseMapMetadata.content?.sha256 !== codebaseMapApprovalRecord.skill?.content_sha256 ||
    codebaseMapMetadata.approval?.status !== "approved" ||
    codebaseMapMetadata.approval?.record !== "06-audit/APPROVED-AGENT-SKILLS-20261208-CODEBASE-MAP-REVIEW.json" ||
    JSON.stringify(codebaseMapMetadata.approval?.approvedHosts) !== JSON.stringify(["codex", "copilot"])) {
  errors.push("Codebase Map review Skill metadata does not match its approval record and content hash.");
}
if (codebaseMapApprovalRecord.skill?.canonical_skill_file !== ".agents/skills/codebase-map-architecture-review/SKILL.md" ||
    codebaseMapApprovalRecord.skill?.copilot_mirror_path !== ".github/skills/codebase-map-architecture-review/") {
  errors.push("Codebase Map review Skill approval record does not identify the canonical and Copilot paths.");
}
for (const hostPath of [
  ".claude/skills/read-only-change-review/SKILL.md",
  ".claude/skills/codebase-map-architecture-review/SKILL.md"
]) {
  if (await exists(hostPath)) errors.push(`Skill is present on an unapproved host path: ${hostPath}.`);
}

for (const entry of publicManifest.files) {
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
