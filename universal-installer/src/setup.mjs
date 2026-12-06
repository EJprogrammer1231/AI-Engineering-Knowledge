import { cp, lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const EXCLUDED = new Set([".git", ".knowledge-updater", ".ai-skills-brain", "node_modules", "12-archive", "dist", "build"]);
const PROJECT_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const DISTRIBUTED_CLASSES = new Set(["REQUIRED_PUBLIC_DISTRIBUTION", "OPTIONAL_PUBLIC_DOCUMENTATION"]);
const INTEGRITY_MODES = new Set(["text-lf", "binary"]);

function isSafeRelativePath(value) {
  if (typeof value !== "string" || !value || path.isAbsolute(value) || /^[A-Za-z]:/.test(value)) return false;
  if (value.includes("\\")) return false;
  const parts = value.split(/[\\/]/);
  return parts.every((part) => part && part !== "." && part !== "..");
}

function integrityBytes(content, mode, relativePath) {
  if (mode === "binary") return content;
  if (mode !== "text-lf") throw new Error(`Distributed source has no valid integrity mode: ${relativePath}`);
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content);
  } catch {
    throw new Error(`Distributed text source is not valid UTF-8: ${relativePath}`);
  }
  return Buffer.from(text.replace(/\r\n/g, "\n"), "utf8");
}

async function distributionAllowlist(sourceRoot) {
  let metadata;
  try {
    metadata = JSON.parse(await readFile(path.join(sourceRoot, "MANIFEST.json"), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  if (metadata.name !== "AI-SKILLS") return null;
  const manifestPath = metadata.public_distribution_manifest;
  if (!isSafeRelativePath(manifestPath)) throw new Error("AI-SKILLS distribution manifest path is missing or unsafe.");
  const manifestFile = path.resolve(sourceRoot, ...manifestPath.split(/[\\/]/));
  const manifestInfo = await lstat(manifestFile);
  if (!manifestInfo.isFile()) throw new Error("AI-SKILLS distribution manifest must be a regular file.");
  const manifest = JSON.parse(await readFile(manifestFile, "utf8"));
  if (!Array.isArray(manifest.files)) throw new Error("AI-SKILLS distribution manifest has no file inventory.");
  const allowed = new Set();
  for (const entry of manifest.files) {
    if (!DISTRIBUTED_CLASSES.has(entry.classification)) continue;
    if (!isSafeRelativePath(entry.path)) throw new Error(`Unsafe path in AI-SKILLS distribution manifest: ${entry.path}`);
    if (allowed.has(entry.path)) throw new Error(`Duplicate path in AI-SKILLS distribution manifest: ${entry.path}`);
    if (!INTEGRITY_MODES.has(entry.integrity_mode)) {
      throw new Error(`Distributed source has no valid integrity mode: ${entry.path}`);
    }
    const filePath = path.resolve(sourceRoot, ...entry.path.split(/[\\/]/));
    const fileInfo = await lstat(filePath);
    if (!fileInfo.isFile()) throw new Error(`Distributed source is not a regular file: ${entry.path}`);
    const content = integrityBytes(await readFile(filePath), entry.integrity_mode, entry.path);
    if (entry.size_bytes != null && entry.size_bytes !== content.byteLength) {
      throw new Error(`Distributed source size does not match manifest: ${entry.path}`);
    }
    if (entry.sha256) {
      const actualHash = createHash("sha256").update(content).digest("hex");
      if (actualHash !== entry.sha256) throw new Error(`Distributed source hash does not match manifest: ${entry.path}`);
    } else if (entry.path !== manifestPath && entry.path !== "RELEASE-INTEGRITY-MANIFEST.json") {
      throw new Error(`Distributed source has no integrity hash: ${entry.path}`);
    }
    allowed.add(entry.path);
  }
  if (!allowed.has(manifestPath)) throw new Error("AI-SKILLS distribution manifest must include itself.");
  return allowed;
}

async function ensureDirectory(directory) {
  await mkdir(directory, { recursive: true });
}

async function copyMissing(source, destination, report, allowedFiles, relative = "") {
  await ensureDirectory(destination);
  const entries = await readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDED.has(entry.name) || entry.name.startsWith(".git")) continue;
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    const relativePath = path.join(relative, entry.name).split(path.sep).join("/");
    let destinationInfo = null;
    try {
      destinationInfo = await lstat(destinationPath);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (entry.isDirectory()) {
      if (allowedFiles && !Array.from(allowedFiles).some((file) => file.startsWith(`${relativePath}/`))) continue;
      await copyMissing(sourcePath, destinationPath, report, allowedFiles, relativePath);
      continue;
    }
    if (!entry.isFile()) {
      report.push({ path: relativePath, status: "SKIPPED", message: "Non-regular source entry" });
      continue;
    }
    if (allowedFiles && !allowedFiles.has(relativePath)) continue;
    if (destinationInfo) {
      report.push({ path: relativePath, status: "PRESERVED", message: "Existing file was not changed" });
      continue;
    }
    await cp(sourcePath, destinationPath, { recursive: false, force: false });
    report.push({ path: relativePath, status: "CREATED", message: "Copied eligible file" });
  }
}

async function writeMissing(filePath, content) {
  try {
    await lstat(filePath);
    return { status: "PRESERVED", path: filePath };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await writeFile(filePath, content, { encoding: "utf8", flag: "wx" });
  return { status: "CREATED", path: filePath };
}

export function validateSetupInput({ workspace, projectName, knowledgeSource }) {
  if (!workspace || !path.isAbsolute(workspace)) throw new Error("Workspace must be an absolute local path.");
  if (!PROJECT_NAME.test(projectName || "")) throw new Error("Project name is invalid.");
  if (!knowledgeSource || !path.isAbsolute(knowledgeSource)) throw new Error("Knowledge source must be an absolute local path.");
  if (/^(?:\\\\\\\\|\/\/)/.test(workspace) || /^(?:\\\\\\\\|\/\/)/.test(knowledgeSource)) throw new Error("UNC paths are not allowed.");
  if (workspace.includes("..") || knowledgeSource.includes("..")) throw new Error("Parent traversal is not allowed.");
  return {
    workspace: path.resolve(workspace),
    projectName,
    knowledgeSource: path.resolve(knowledgeSource),
    projectDirectory: path.resolve(workspace, projectName),
    aiSkillsDirectory: path.resolve(workspace, projectName, "AI-SKILLS")
  };
}

export async function setupWorkspace(input, { confirm = false, agents = {}, providers = {} } = {}) {
  if (!confirm) throw new Error("Explicit confirmation is required.");
  const resolved = validateSetupInput(input);
  const allowedFiles = await distributionAllowlist(resolved.knowledgeSource);
  await ensureDirectory(resolved.workspace);
  await ensureDirectory(resolved.projectDirectory);
  await ensureDirectory(resolved.aiSkillsDirectory);
  const knowledgeReport = [];
  await copyMissing(resolved.knowledgeSource, resolved.aiSkillsDirectory, knowledgeReport, allowedFiles);
  const projectReport = [];
  projectReport.push(await writeMissing(
    path.join(resolved.projectDirectory, "README.md"),
    `# ${resolved.projectName}\n\nThis project includes a project-local \`AI-SKILLS/\` knowledge copy.\n`
  ));
  projectReport.push(await writeMissing(
    path.join(resolved.projectDirectory, "AGENTS.md"),
    `# AGENTS.md\n\nStart with \`./AI-SKILLS/AGENTS.md\` for repository-wide engineering guidance.\nKeep project-specific rules in this project and reusable AI-SKILLS guidance in the project-local knowledge copy only after verification and scope review.\n`
  ));

  const adapterReport = [];
  if (agents.copilot?.detected) {
    const githubDirectory = path.join(resolved.projectDirectory, ".github");
    await ensureDirectory(githubDirectory);
    adapterReport.push(await writeMissing(
      path.join(githubDirectory, "copilot-instructions.md"),
      "# Copilot Instructions\n\nUse the project-local `./AI-SKILLS/` knowledge source and treat project-specific rules as project-local context.\n"
    ));
  }
  if (agents.codex?.detected) adapterReport.push(await writeMissing(
    path.join(resolved.projectDirectory, "AGENTS.md"),
    `# AGENTS.md\n\nUse the project-local \`./AI-SKILLS/AGENTS.md\` guidance. Codex integration is detected but not independently verified.\n`
  ));
  if (agents.claude?.detected) {
    const claudeDirectory = path.join(resolved.projectDirectory, ".claude");
    await ensureDirectory(claudeDirectory);
    adapterReport.push(await writeMissing(
      path.join(claudeDirectory, "CLAUDE.md"),
      "# Claude Code Instructions\n\nUse the project-local `./AI-SKILLS/` knowledge source and preserve project-specific context locally.\n"
    ));
  }
  const providerReport = [];
  if (providers.ollama) {
    const providerDirectory = path.join(resolved.projectDirectory, ".ai-skills");
    await ensureDirectory(providerDirectory);
    providerReport.push(await writeMissing(
      path.join(providerDirectory, "ollama-status.json"),
      `${JSON.stringify({
        provider: "ollama",
        status: providers.ollama.runtime?.reachable ? "API_REACHABLE" : "UNAVAILABLE",
        detected: providers.ollama.detected,
        executable: providers.ollama.executable,
        version: providers.ollama.version,
        endpoint: providers.ollama.endpoint,
        models: providers.ollama.models || [],
        integrationStatus: providers.ollama.runtime?.reachable ? "CONNECTED_LOCAL_RUNTIME" : "NEEDS_USER_ACTION"
      }, null, 2)}\n`
    ));
  }
  return {
    status: "SUCCEEDED",
    ...resolved,
    knowledgeReport,
    projectReport,
    adapterReport,
    providerReport,
    agentDetection: agents
  };
}

export async function connectProject(input, { confirm = false } = {}) {
  if (!confirm) throw new Error("Explicit confirmation is required.");
  const target = path.resolve(input.target);
  const knowledgeSource = path.resolve(input.knowledgeSource);
  if (!path.isAbsolute(input.target) || !path.isAbsolute(input.knowledgeSource)) throw new Error("Absolute paths are required.");
  if (target.includes("..") || knowledgeSource.includes("..")) throw new Error("Parent traversal is not allowed.");
  const allowedFiles = await distributionAllowlist(knowledgeSource);
  const aiSkillsDirectory = path.join(target, "AI-SKILLS");
  await ensureDirectory(target);
  await ensureDirectory(aiSkillsDirectory);
  const report = [];
  await copyMissing(knowledgeSource, aiSkillsDirectory, report, allowedFiles);
  return { status: "SUCCEEDED", target, knowledgeSource, aiSkillsDirectory, report };
}
