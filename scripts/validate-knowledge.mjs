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

async function readJson(relativePath) {
  try {
    return JSON.parse(await readFile(path.join(root, relativePath), "utf8"));
  } catch (error) {
    errors.push(`${relativePath}: ${error.message}`);
    return null;
  }
}

async function findAgentSkills(relativeDirectory = ".agents/skills") {
  const directory = path.join(root, relativeDirectory);
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    errors.push(`${relativeDirectory}: ${error.message}`);
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const child = path.posix.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) files.push(...await findAgentSkills(child));
    else if (entry.isFile() && entry.name === "SKILL.md") files.push(child);
  }
  return files;
}

async function findMarkdownFiles(relativeDirectory = "") {
  const directory = path.join(root, relativeDirectory);
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if ([".git", ".knowledge-updater", "dist", "node_modules", "12-archive"].includes(entry.name)) continue;
      files.push(...await findMarkdownFiles(path.posix.join(relativeDirectory, entry.name)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push(path.posix.join(relativeDirectory, entry.name));
    }
  }
  return files;
}

async function findArchivedFiles(relativeDirectory = "12-archive/release-evidence") {
  const directory = path.join(root, relativeDirectory);
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    errors.push(`${relativeDirectory}: ${error.message}`);
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const child = path.posix.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await findArchivedFiles(child));
    } else if (entry.isFile()) {
      files.push(child);
    } else {
      errors.push(`${child}: archived entries must be regular files or directories.`);
    }
  }
  return files;
}

const manifest = await readJson("MANIFEST.json");
const distributionManifest = manifest?.public_distribution_manifest
  ? await readJson(manifest.public_distribution_manifest)
  : null;
const distributionFiles = distributionManifest?.files || [];
const seenDistributionPaths = new Set();
const duplicateDistributionPaths = new Set();
for (const entry of distributionFiles) {
  if (seenDistributionPaths.has(entry.path)) duplicateDistributionPaths.add(entry.path);
  seenDistributionPaths.add(entry.path);
}
if (duplicateDistributionPaths.size) {
  errors.push(`PUBLIC-DISTRIBUTION-MANIFEST: duplicate file entries: ${[...duplicateDistributionPaths].join(", ")}.`);
}
const distributionClassByPath = new Map(distributionFiles.map((entry) => [entry.path, entry.classification]));
const candidateSkillPaths = new Set(manifest?.candidate_agent_skills || []);
const approvedCodexOnlySkillPaths = new Set(manifest?.approved_codex_only_agent_skills || []);
const indexText = await readFile(path.join(root, "09-shared-knowledge/skill-index.md"), "utf8");
const changelog = await readFile(path.join(root, "08-governance/changelog.md"), "utf8");
const latestVersion = changelog.match(/^##\s+(Unreleased|\d+\.\d+\.\d+)\s*[-—–]/im)?.[1];

if (!latestVersion) errors.push("08-governance/changelog.md: no semantic-version release heading found.");
if (manifest && latestVersion && manifest.version !== latestVersion) {
  errors.push(`MANIFEST.json: version ${manifest.version} does not match latest changelog version ${latestVersion}.`);
}

for (const relativePath of manifest?.root_files || []) {
  if (!await exists(relativePath)) errors.push(`MANIFEST.json: missing root file ${relativePath}.`);
}

for (const relativePath of manifest?.agent_skills || []) {
  if (!await exists(relativePath)) errors.push(`MANIFEST.json: missing Agent Skill ${relativePath}.`);
}
for (const relativePath of manifest?.approved_codex_only_agent_skills || []) {
  if (!await exists(relativePath)) errors.push(`MANIFEST.json: missing approved Codex-only Agent Skill ${relativePath}.`);
}
for (const relativePath of manifest?.candidate_agent_skills || []) {
  if (!await exists(relativePath) && distributionClassByPath.get(relativePath) !== "NEEDS_OWNER_REVIEW") {
    errors.push(`MANIFEST.json: missing candidate Agent Skill is not explicitly deferred for owner review: ${relativePath}.`);
  }
}

const indexReferences = [...indexText.matchAll(/`([^`]+\.md)`/g)].map((match) => match[1]);
for (const relativePath of new Set(indexReferences)) {
  if (!await exists(relativePath) && distributionClassByPath.get(relativePath) !== "NEEDS_OWNER_REVIEW") {
    errors.push(`09-shared-knowledge/skill-index.md: broken reference ${relativePath}.`);
  }
}

const markdownFiles = await findMarkdownFiles();
for (const sourcePath of markdownFiles) {
  const markdown = await readFile(path.join(root, sourcePath), "utf8");
  for (const [, rawTarget] of markdown.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const raw = rawTarget.trim();
    const target = raw.startsWith("<") ? raw.slice(1, raw.indexOf(">")) : raw.split(/\s+/, 1)[0];
    if (!target || /^(?:https?:|mailto:|tel:|data:)/i.test(target)) continue;
    const withoutFragment = target.split("#", 1)[0].split("?", 1)[0];
    if (!withoutFragment) continue;
    let decoded;
    try {
      decoded = decodeURIComponent(withoutFragment);
    } catch {
      errors.push(`${sourcePath}: invalid percent-encoding in Markdown link ${target}.`);
      continue;
    }
    const destination = path.posix.normalize(path.posix.join(path.posix.dirname(sourcePath), decoded));
    if (!await exists(destination) && distributionClassByPath.get(destination) !== "NEEDS_OWNER_REVIEW") {
      errors.push(`${sourcePath}: broken Markdown link ${target}.`);
    }
  }
}

const releaseEvidencePrefix = "12-archive/release-evidence/";
const expectedReleaseEvidenceCount = 59;
const archiveEntries = distributionFiles.filter((entry) => entry.path.startsWith(releaseEvidencePrefix));
const expectedArchivePaths = new Set(archiveEntries.map((entry) => entry.path));
if (archiveEntries.length !== expectedReleaseEvidenceCount) {
  errors.push(`12-archive/release-evidence: expected exactly ${expectedReleaseEvidenceCount} unique manifest entries, found ${archiveEntries.length}.`);
}
for (const entry of archiveEntries) {
  if (entry.classification !== "NEEDS_OWNER_REVIEW") {
    errors.push(`${entry.path}: archived release evidence must remain classified NEEDS_OWNER_REVIEW.`);
  }
}
const archivedFiles = await findArchivedFiles();
const actualArchivePaths = new Set(archivedFiles);
const missingArchivePaths = [...expectedArchivePaths].filter((file) => !actualArchivePaths.has(file));
const unexpectedArchivePaths = [...actualArchivePaths].filter((file) => !expectedArchivePaths.has(file));
if (missingArchivePaths.length || unexpectedArchivePaths.length) {
  errors.push(`12-archive/release-evidence inventory mismatch (missing: ${missingArchivePaths.join(", ") || "none"}; unexpected: ${unexpectedArchivePaths.join(", ") || "none"}).`);
}
const archivedMarkdownFiles = archivedFiles.filter((file) => file.toLowerCase().endsWith(".md"));
for (const sourcePath of archivedMarkdownFiles) {
  const markdown = await readFile(path.join(root, sourcePath), "utf8");
  for (const [, rawTarget] of markdown.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const raw = rawTarget.trim();
    const target = raw.startsWith("<") ? raw.slice(1, raw.indexOf(">")) : raw.split(/\s+/, 1)[0];
    if (!target || /^(?:https?:|mailto:|tel:|data:)/i.test(target)) continue;
    const withoutFragment = target.split("#", 1)[0].split("?", 1)[0];
    if (!withoutFragment) continue;
    let decoded;
    try {
      decoded = decodeURIComponent(withoutFragment);
    } catch {
      errors.push(`${sourcePath}: invalid percent-encoding in Markdown link ${target}.`);
      continue;
    }
    const destination = path.posix.normalize(path.posix.join(path.posix.dirname(sourcePath), decoded));
    if (!await exists(destination)) {
      errors.push(`${sourcePath}: broken archived Markdown link ${target}.`);
    }
  }
}

const candidateHeading = indexText.indexOf("## Candidate Agent Skill entry points");
const candidateSection = candidateHeading < 0 ? "" : indexText.slice(candidateHeading);
const indexedCandidates = new Set([...candidateSection.matchAll(/`([^`]+\.md)`/g)].map((match) => match[1]));
for (const relativePath of manifest?.candidate_agent_skills || []) {
  if (!indexedCandidates.has(relativePath)) {
    errors.push(`MANIFEST.json: candidate Agent Skill ${relativePath} is not listed in the candidate index section.`);
  }
}

const agentSkillFiles = await findAgentSkills();
const declaredAgentSkills = new Set([
  ...(manifest?.agent_skills || []),
  ...(manifest?.approved_codex_only_agent_skills || []),
  ...(manifest?.candidate_agent_skills || [])
]);
for (const relativePath of agentSkillFiles) {
  const markdown = await readFile(path.join(root, relativePath), "utf8");
  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] || "";
  const name = frontmatter.match(/^name:\s*(.+?)\s*$/m)?.[1]?.replace(/^['"]|['"]$/g, "");
  const description = frontmatter.match(/^description:\s*(.+?)\s*$/m)?.[1]?.trim();
  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    errors.push(`${relativePath}: missing or invalid Agent Skill name frontmatter.`);
  }
  if (!description) errors.push(`${relativePath}: missing Agent Skill description frontmatter.`);
  if (approvedCodexOnlySkillPaths.has(relativePath)) {
    const approvalStatus = frontmatter.match(/^  approval_status:\s*(.+?)\s*$/m)?.[1];
    const hostScope = frontmatter.match(/^  host_scope:\s*(.+?)\s*$/m)?.[1];
    const licenseName = frontmatter.match(/^license:\s*(.+?)\s*$/m)?.[1];
    const provenance = frontmatter.match(/^  provenance:\s*(.+?)\s*$/m)?.[1];
    if (approvalStatus !== "APPROVED") errors.push(`${relativePath}: approval_status metadata must be APPROVED.`);
    if (hostScope !== "CODEX_COMPATIBLE_AGENTS_ONLY") errors.push(`${relativePath}: host_scope metadata must be CODEX_COMPATIBLE_AGENTS_ONLY.`);
    if (!licenseName) errors.push(`${relativePath}: missing license metadata.`);
    if (!provenance) errors.push(`${relativePath}: missing provenance metadata.`);
  }
  if (!declaredAgentSkills.has(relativePath)) {
    errors.push(`${relativePath}: not classified in MANIFEST.json as approved or candidate.`);
  }
}
for (const relativePath of declaredAgentSkills) {
  const absentReviewedCandidate = candidateSkillPaths.has(relativePath) &&
    distributionClassByPath.get(relativePath) === "NEEDS_OWNER_REVIEW" &&
    !await exists(relativePath);
  if (!agentSkillFiles.includes(relativePath) && !absentReviewedCandidate) {
    errors.push(`MANIFEST.json: declared Agent Skill is not a discovered SKILL.md file: ${relativePath}.`);
  }
}

for (const relativePath of approvedCodexOnlySkillPaths) {
  const directory = path.posix.dirname(relativePath);
  const publicEntry = distributionManifest?.files?.find((entry) => entry.path === relativePath);
  if (!publicEntry) {
    errors.push(`PUBLIC-DISTRIBUTION-MANIFEST: missing approved Codex-only skill ${relativePath}.`);
  } else if (publicEntry.classification !== "APPROVED_CODEX_COMPATIBLE_AGENTS_ONLY") {
    errors.push(`${relativePath}: public manifest classification must be APPROVED_CODEX_COMPATIBLE_AGENTS_ONLY.`);
  }
  for (const entry of distributionManifest?.files || []) {
    if (entry.path.startsWith(`${directory}/`) &&
        entry.classification !== "APPROVED_CODEX_COMPATIBLE_AGENTS_ONLY") {
      errors.push(`${entry.path}: skill subtree must use APPROVED_CODEX_COMPATIBLE_AGENTS_ONLY classification.`);
    }
  }
}

const copilotSkillDirectory = path.join(root, ".github", "skills");
try {
  await readdir(copilotSkillDirectory);
  const entries = await readdir(copilotSkillDirectory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && [...approvedCodexOnlySkillPaths].some((approvedPath) =>
      entry.name === path.posix.basename(path.posix.dirname(approvedPath))
    )) {
      errors.push(`GitHub Copilot discovery directory exposes approved Codex-only skill: .github/skills/${entry.name}.`);
    }
  }
} catch {}

if (errors.length) {
  console.error(`Knowledge validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Knowledge validation passed: ${new Set(indexReferences).size} indexed Markdown references, ${markdownFiles.length} Markdown files checked, ${agentSkillFiles.length} classified Agent Skills, manifest ${manifest.version}.`);
}
