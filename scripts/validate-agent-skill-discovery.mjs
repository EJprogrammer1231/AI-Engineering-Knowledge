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

const manifest = JSON.parse(await readFile(path.join(root, "MANIFEST.json"), "utf8"));
const publicManifest = JSON.parse(await readFile(path.join(root, manifest.public_distribution_manifest), "utf8"));
const releaseIntegrity = JSON.parse(await readFile(path.join(root, "RELEASE-INTEGRITY-MANIFEST.json"), "utf8"));
const approvalRecord = JSON.parse(await readFile(
  path.join(root, "06-audit/APPROVED-CODEX-SKILLS-20261206.json"),
  "utf8"
));

const expected = [
  "project-evidence-documentation",
  "web-color-system",
  "web-content-clarity",
  "web-responsive-design",
  "web-typography"
];
const approvedPaths = manifest.approved_codex_only_agent_skills || [];
if (approvedPaths.length !== 5) errors.push("MANIFEST.json must list exactly five approved Codex-only Agent Skills.");
if (approvalRecord.status !== "OWNER_APPROVAL_RESOLVED") errors.push("Approval record status must be OWNER_APPROVAL_RESOLVED.");
if (approvalRecord.approved_host_scope !== "CODEX_COMPATIBLE_AGENTS_ONLY") {
  errors.push("Approval record host scope must be CODEX_COMPATIBLE_AGENTS_ONLY.");
}
if (approvalRecord.skills.length !== 5) errors.push("Approval record must contain exactly five skills.");

for (const name of expected) {
  const skillPath = `.agents/skills/${name}/SKILL.md`;
  if (!await exists(skillPath)) {
    errors.push(`Missing approved skill: ${skillPath}`);
    continue;
  }
  if (!approvedPaths.includes(skillPath)) errors.push(`${skillPath} is missing from MANIFEST.json approved Codex-only skills.`);

  const markdown = await readFile(path.join(root, skillPath), "utf8");
  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] || "";
  if (!/^name:\s*/m.test(frontmatter) || !/^description:\s*/m.test(frontmatter)) {
    errors.push(`${skillPath} has incomplete required frontmatter.`);
  }
  if (!/^license:\s*MIT\s*$/m.test(frontmatter)) errors.push(`${skillPath} must declare repository MIT license metadata.`);
  if (!/^  approval_status:\s*APPROVED\s*$/m.test(frontmatter)) {
    errors.push(`${skillPath} must declare approval_status: APPROVED.`);
  }
  if (!/^  host_scope:\s*CODEX_COMPATIBLE_AGENTS_ONLY\s*$/m.test(frontmatter)) {
    errors.push(`${skillPath} must declare CODEX_COMPATIBLE_AGENTS_ONLY host scope.`);
  }
  if (!/^  provenance:\s*\S.+$/m.test(frontmatter)) errors.push(`${skillPath} must declare provenance metadata.`);

  const publicEntries = publicManifest.files.filter((entry) =>
    entry.path === skillPath || entry.path.startsWith(`.agents/skills/${name}/`)
  );
  if (!publicEntries.length) errors.push(`${skillPath} is absent from the public distribution manifest.`);
  for (const entry of publicEntries) {
    if (entry.classification !== "APPROVED_CODEX_COMPATIBLE_AGENTS_ONLY") {
      errors.push(`${entry.path} must be classified APPROVED_CODEX_COMPATIBLE_AGENTS_ONLY.`);
    }
  }
}

for (const skill of approvalRecord.skills) {
  if (!expected.includes(skill.name)) errors.push(`Unexpected skill in approval record: ${skill.name}`);
  if (skill.approval_status !== "APPROVED") errors.push(`${skill.name} approval status is not APPROVED.`);
  if (skill.host_scope !== "CODEX_COMPATIBLE_AGENTS_ONLY") {
    errors.push(`${skill.name} host scope is not CODEX_COMPATIBLE_AGENTS_ONLY.`);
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
for (const directory of copilotSkills) {
  if (expected.some((name) => directory === `.github/skills/${name}`)) {
    errors.push(`Copilot discovery path exposes approved Codex-only skill: ${directory}`);
  }
}

const manifestSkillPaths = new Set([
  ...(manifest.agent_skills || []),
  ...(manifest.approved_codex_only_agent_skills || [])
]);
for (const skillDirectory of codexSkills) {
  const skillPath = `${skillDirectory}/SKILL.md`;
  if (!manifestSkillPaths.has(skillPath)) {
    errors.push(`Unclassified Agent Skill is discoverable by Codex: ${skillPath}`);
  }
}

const releasePaths = new Set(releaseIntegrity.files.map((entry) => entry.path));
const proposedSamplePaths = [
  "skill-library/skills/read-only-change-review/SKILL.md",
  "skill-library/skills/read-only-change-review/skill.json"
];
for (const skillPath of proposedSamplePaths) {
  const entry = publicManifest.files.find((file) => file.path === skillPath);
  if (!entry || entry.classification !== "EXCLUDE_UNRELATED_OR_UNAPPROVED") {
    errors.push(`${skillPath} must remain explicitly excluded as a proposed unapproved sample.`);
  }
  if (releasePaths.has(skillPath)) {
    errors.push(`${skillPath} must not appear in the public release inventory.`);
  }
}
for (const hostPath of [
  ".agents/skills/read-only-change-review/SKILL.md",
  ".github/skills/read-only-change-review/SKILL.md",
  ".claude/skills/read-only-change-review/SKILL.md"
]) {
  if (await exists(hostPath)) errors.push(`Owner-excluded proposal is host-discoverable at ${hostPath}.`);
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
  console.log("Agent Skill discovery validation passed: 5 approved Codex-only skills; 0 Copilot skill paths; all manifests agree.");
}
