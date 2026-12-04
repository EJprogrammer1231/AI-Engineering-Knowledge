import { cp, lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const EXCLUDED = new Set([".git", ".knowledge-updater", "node_modules", "12-archive", "dist", "build"]);
const PROJECT_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

async function ensureDirectory(directory) {
  await mkdir(directory, { recursive: true });
}

async function copyMissing(source, destination, report, relative = "") {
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
      await copyMissing(sourcePath, destinationPath, report, relativePath);
      continue;
    }
    if (!entry.isFile()) {
      report.push({ path: relativePath, status: "SKIPPED", message: "Non-regular source entry" });
      continue;
    }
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

export async function setupWorkspace(input, { confirm = false, agents = {} } = {}) {
  if (!confirm) throw new Error("Explicit confirmation is required.");
  const resolved = validateSetupInput(input);
  await ensureDirectory(resolved.workspace);
  await ensureDirectory(resolved.projectDirectory);
  await ensureDirectory(resolved.aiSkillsDirectory);
  const knowledgeReport = [];
  await copyMissing(resolved.knowledgeSource, resolved.aiSkillsDirectory, knowledgeReport);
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
  return {
    status: "SUCCEEDED",
    ...resolved,
    knowledgeReport,
    projectReport,
    adapterReport,
    agentDetection: agents
  };
}

export async function connectProject(input, { confirm = false } = {}) {
  if (!confirm) throw new Error("Explicit confirmation is required.");
  const target = path.resolve(input.target);
  const knowledgeSource = path.resolve(input.knowledgeSource);
  if (!path.isAbsolute(input.target) || !path.isAbsolute(input.knowledgeSource)) throw new Error("Absolute paths are required.");
  if (target.includes("..") || knowledgeSource.includes("..")) throw new Error("Parent traversal is not allowed.");
  const aiSkillsDirectory = path.join(target, "AI-SKILLS");
  await ensureDirectory(target);
  await ensureDirectory(aiSkillsDirectory);
  const report = [];
  await copyMissing(knowledgeSource, aiSkillsDirectory, report);
  return { status: "SUCCEEDED", target, knowledgeSource, aiSkillsDirectory, report };
}
