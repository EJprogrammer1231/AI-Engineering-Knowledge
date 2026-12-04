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

const manifest = await readJson("MANIFEST.json");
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

for (const relativePath of [...(manifest?.agent_skills || []), ...(manifest?.candidate_agent_skills || [])]) {
  if (!await exists(relativePath)) errors.push(`MANIFEST.json: missing Agent Skill ${relativePath}.`);
}

const indexReferences = [...indexText.matchAll(/`([^`]+\.md)`/g)].map((match) => match[1]);
for (const relativePath of new Set(indexReferences)) {
  if (!await exists(relativePath)) errors.push(`09-shared-knowledge/skill-index.md: broken reference ${relativePath}.`);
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
    if (!await exists(destination)) errors.push(`${sourcePath}: broken Markdown link ${target}.`);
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
  if (!declaredAgentSkills.has(relativePath)) {
    errors.push(`${relativePath}: not classified in MANIFEST.json as approved or candidate.`);
  }
}
for (const relativePath of declaredAgentSkills) {
  if (!agentSkillFiles.includes(relativePath)) {
    errors.push(`MANIFEST.json: declared Agent Skill is not a discovered SKILL.md file: ${relativePath}.`);
  }
}

if (errors.length) {
  console.error(`Knowledge validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Knowledge validation passed: ${new Set(indexReferences).size} indexed Markdown references, ${markdownFiles.length} Markdown files checked, ${agentSkillFiles.length} classified Agent Skills, manifest ${manifest.version}.`);
}
