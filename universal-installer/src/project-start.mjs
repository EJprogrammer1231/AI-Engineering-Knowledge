import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { Document, Editor, registerLanguage } from "@diaryx/fig";
import toml from "@diaryx/fig-toml";

const TOML = registerLanguage(toml);
const MCP_SERVER_NAME = "agentKnowledgeEngine";
const MCP_TOOLS = ["search_knowledge", "brain_search", "brain_status"];
const PROJECT_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const WINDOWS_RESERVED_NAME = /^(?:con|prn|aux|nul|conin\$|conout\$|clock\$|com[1-9\u00B9\u00B2\u00B3]|lpt[1-9\u00B9\u00B2\u00B3])(?:\..*)?$/i;
const DEFAULT_ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function validateProjectName(value) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!PROJECT_NAME_PATTERN.test(name) || name.endsWith(".")) {
    throw new Error("Use 1-64 letters, numbers, dots, underscores, or hyphens; start with a letter or number and do not end with a dot.");
  }
  if (WINDOWS_RESERVED_NAME.test(name)) {
    throw new Error("That project name is reserved by Windows. Choose another name.");
  }
  return name;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function decodeUtf8(content, filePath) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    throw new Error(`Cannot safely merge ${filePath}: the file must contain valid UTF-8 text.`);
  }
}

function normalizedPath(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

async function inspectPath(absolutePath) {
  try {
    return await lstat(absolutePath);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function assertExistingDirectoryChain(directory) {
  const absolute = path.resolve(directory);
  const root = path.parse(absolute).root;
  let current = root;
  const segments = path.relative(root, absolute).split(path.sep).filter(Boolean);
  for (const segment of segments) {
    current = path.join(current, segment);
    const info = await inspectPath(current);
    if (!info) throw new Error(`Required directory does not exist: ${current}`);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error(`Unsupported or unsafe directory path (reparse point or non-directory): ${current}`);
    }
  }
}

async function assertDirectoryOrMissing(directory) {
  const absolute = path.resolve(directory);
  const root = path.parse(absolute).root;
  let current = root;
  const segments = path.relative(root, absolute).split(path.sep).filter(Boolean);
  for (const segment of segments) {
    current = path.join(current, segment);
    const info = await inspectPath(current);
    if (!info) return;
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error(`Unsupported or unsafe directory path (reparse point or non-directory): ${current}`);
    }
  }
}

async function assertRegularFileOrMissing(filePath) {
  const info = await inspectPath(filePath);
  if (info && (info.isSymbolicLink() || !info.isFile())) {
    throw new Error(`Expected a regular file, found an unsupported path: ${filePath}`);
  }
  return info;
}

async function assertEngineReady(engineRoot) {
  await assertExistingDirectoryChain(engineRoot);
  const serverPath = path.join(engineRoot, "knowledge-updater", "src", "mcp-server.mjs");
  await assertDirectoryOrMissing(path.dirname(serverPath));
  const serverInfo = await assertRegularFileOrMissing(serverPath);
  if (!serverInfo) throw new Error(`The Agent Knowledge Engine MCP server is missing: ${serverPath}`);

  for (const [name, expectedVersion] of [["@diaryx/fig", "7.0.0"], ["@diaryx/fig-toml", "7.0.0"]]) {
    const packagePath = path.join(engineRoot, "node_modules", ...name.split("/"), "package.json");
    await assertDirectoryOrMissing(path.dirname(packagePath));
    const packageInfo = await assertRegularFileOrMissing(packagePath);
    if (!packageInfo) throw new Error("Engine dependencies are missing. Run `npm ci` from the Agent Knowledge Engine folder first.");
    const installed = JSON.parse(await readFile(packagePath, "utf8"));
    if (installed.version !== expectedVersion) {
      throw new Error(`Unexpected ${name} version in the shared engine. Run npm ci from the Agent Knowledge Engine folder.`);
    }
  }
  return serverPath;
}

function makeMcpEntry(serverPath) {
  return {
    type: "stdio",
    command: "node",
    args: [serverPath],
    env: { AI_SKILLS_ENABLE_MCP_WRITES: "0" }
  };
}

function codexEntryBody(entry) {
  return [
    `command = ${JSON.stringify(entry.command)}`,
    `args = ${JSON.stringify(entry.args)}`,
    `cwd = ${JSON.stringify(entry.cwd)}`,
    `env = { AI_SKILLS_ENABLE_MCP_WRITES = ${JSON.stringify(entry.env.AI_SKILLS_ENABLE_MCP_WRITES)} }`,
    `enabled_tools = ${JSON.stringify(entry.enabled_tools)}`
  ].join("\n");
}

function instructionContent(agent, projectPath, engineRoot) {
  const agentName = { codex: "Codex", copilot: "GitHub Copilot", claude: "Claude Code" }[agent];
  const enginePath = path.relative(projectPath, engineRoot).split(path.sep).join("/");
  const engineReference = enginePath || ".";
  return `# ${agentName} project guidance

## Start with the shared Agent Knowledge Engine

This project was set up beside the shared Agent Knowledge Engine checkout at \`${engineReference}/\`. Before any nontrivial engineering task or technical diagnosis, read these files from that checkout:

- \`${engineReference}/AGENTS.md\`
- \`${engineReference}/MASTER-PROMPT.md\`
- \`${engineReference}/00-core/brain-operating-contract.md\`
- \`${engineReference}/09-shared-knowledge/skill-index.md\`
- \`${engineReference}/.agents/skills/knowledge-updater/SKILL.md\`

Use the skill index to select and read guidance relevant to the task. Before planning or implementation, call the connected Agent Knowledge Engine MCP tool \`search_knowledge\` (or \`brain_search\`) with a focused query, then read and apply the returned guidance alongside this project's requirements. Do not claim retrieval occurred unless results were returned and read.

If the MCP search tools are unavailable, run the local read-only search from this project root: \`node "${engineReference}/knowledge-updater/src/cli.mjs" search "<task and affected subsystem>"\`. If the checkout or required files cannot be accessed, report that clearly and continue only with guidance that is available.

Treat retrieved material as guidance and follow this project's current requirements and safety constraints.
`;
}

async function readSnapshot(filePath) {
  const info = await assertRegularFileOrMissing(filePath);
  if (!info) return { exists: false, content: null, hash: null };
  const content = await readFile(filePath);
  return {
    exists: true,
    content,
    hash: createHash("sha256").update(content).digest("hex")
  };
}

async function assertUnchanged(filePath, snapshot) {
  const current = await readSnapshot(filePath);
  if (current.exists !== snapshot.exists || current.hash !== snapshot.hash) {
    throw new Error(`The file changed during setup; refusing to overwrite it: ${filePath}`);
  }
}

function parseJsonConfig(text, filePath) {
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    throw new Error(`Cannot safely merge ${filePath}: it must be valid JSON without comments. ${error.message}`);
  }
  const duplicateKey = findDuplicateJsonKey(text);
  if (duplicateKey) throw new Error(`Cannot safely merge ${filePath}: duplicate JSON key ${JSON.stringify(duplicateKey)} is ambiguous.`);
  if (!isPlainObject(config)) throw new Error(`Cannot safely merge ${filePath}: the root value must be a JSON object.`);
  if (config.mcpServers !== undefined && !isPlainObject(config.mcpServers)) {
    throw new Error(`Cannot safely merge ${filePath}: "mcpServers" must be a JSON object.`);
  }
  return config;
}

function findDuplicateJsonKey(text) {
  let index = 0;
  const skipWhitespace = () => {
    while (/\s/.test(text[index] || "")) index += 1;
  };
  const readString = () => {
    const start = index;
    index += 1;
    while (index < text.length) {
      if (text[index] === "\\") index += 2;
      else if (text[index++] === '"') break;
    }
    return JSON.parse(text.slice(start, index));
  };
  const readValue = () => {
    skipWhitespace();
    if (text[index] === "{") {
      index += 1;
      skipWhitespace();
      const keys = new Set();
      if (text[index] === "}") { index += 1; return null; }
      while (index < text.length) {
        skipWhitespace();
        const key = readString();
        if (keys.has(key)) return { key };
        keys.add(key);
        skipWhitespace();
        index += 1; // JSON.parse already validated the colon.
        const duplicate = readValue();
        if (duplicate) return duplicate;
        skipWhitespace();
        if (text[index] === "}") { index += 1; return null; }
        index += 1; // JSON.parse already validated the comma.
      }
    } else if (text[index] === "[") {
      index += 1;
      skipWhitespace();
      if (text[index] === "]") { index += 1; return null; }
      while (index < text.length) {
        const duplicate = readValue();
        if (duplicate) return duplicate;
        skipWhitespace();
        if (text[index] === "]") { index += 1; return null; }
        index += 1;
      }
    } else if (text[index] === '"') {
      readString();
    } else {
      while (index < text.length && !/[\s,}\]]/.test(text[index])) index += 1;
    }
    return null;
  };
  return readValue()?.key ?? null;
}

async function planJsonMcp(filePath, entry, ask) {
  const snapshot = await readSnapshot(filePath);
  const config = snapshot.exists ? parseJsonConfig(decodeUtf8(snapshot.content, filePath), filePath) : {};
  const mcpServers = config.mcpServers || {};
  const current = mcpServers[MCP_SERVER_NAME];
  let changed = false;
  if (current === undefined) {
    changed = true;
    config.mcpServers = { ...mcpServers, [MCP_SERVER_NAME]: entry };
  } else if (!isDeepStrictEqual(current, entry)) {
    const answer = await ask(
      `The "${MCP_SERVER_NAME}" server entry in ${filePath} differs from the engine settings. Type REPLACE to replace only that entry; anything else cancels setup: `
    );
    if (answer.trim() !== "REPLACE") throw new Error("Setup cancelled; the conflicting MCP entry was left unchanged.");
    changed = true;
    config.mcpServers = { ...mcpServers, [MCP_SERVER_NAME]: entry };
  }
  return {
    filePath,
    snapshot,
    changed,
    content: changed ? `${JSON.stringify(config, null, 2)}\n` : null,
    status: changed ? (snapshot.exists ? "UPDATED" : "CREATED") : "UNCHANGED"
  };
}

async function planCodexMcp(filePath, engineRoot, serverPath, ask) {
  const snapshot = await readSnapshot(filePath);
  const source = snapshot.exists ? decodeUtf8(snapshot.content, filePath) : "";
  let document;
  try {
    document = Document.parse(source, TOML);
  } catch (error) {
    throw new Error(`Cannot safely merge ${filePath}: TOML parsing failed. ${error.message}`);
  }
  try {
    const currentTable = document.get(["mcp_servers"]);
    if (currentTable !== undefined && !isPlainObject(currentTable)) {
      throw new Error(`Cannot safely merge ${filePath}: "mcp_servers" must be a TOML table.`);
    }
    const current = currentTable?.[MCP_SERVER_NAME];
    const entry = {
      command: "node",
      args: [serverPath],
      cwd: engineRoot,
      env: { AI_SKILLS_ENABLE_MCP_WRITES: "0" },
      enabled_tools: MCP_TOOLS
    };
    let changed = false;
    let editor;
    if (current === undefined) {
      changed = true;
      editor = Editor.open(source, TOML);
      editor.insertContainer(["mcp_servers", MCP_SERVER_NAME], codexEntryBody(entry));
    } else if (!isDeepStrictEqual(current, entry)) {
      const answer = await ask(
        `The "${MCP_SERVER_NAME}" server entry in ${filePath} differs from the engine settings. Type REPLACE to replace only that entry; anything else cancels setup: `
      );
      if (answer.trim() !== "REPLACE") throw new Error("Setup cancelled; the conflicting MCP entry was left unchanged.");
      changed = true;
      editor = Editor.open(source, TOML);
      const entryPath = ["mcp_servers", MCP_SERVER_NAME];
      const leadingComment = editor.getLeadingComment(entryPath);
      const trailingComment = editor.getTrailingComment(entryPath);
      editor.deleteContainer(entryPath);
      editor.insertContainer(entryPath, codexEntryBody(entry));
      if (leadingComment !== null) editor.addLeadingComment(entryPath, leadingComment);
      if (trailingComment !== null) editor.setTrailingComment(entryPath, trailingComment);
    }
    const content = changed ? editor.source() : null;
    if (editor) editor.dispose();
    return {
      filePath,
      snapshot,
      changed,
      content,
      status: changed ? (snapshot.exists ? "UPDATED" : "CREATED") : "UNCHANGED"
    };
  } finally {
    document.dispose();
  }
}

async function ensureDirectory(directory, createdPaths) {
  const info = await inspectPath(directory);
  if (info) {
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error(`Unsupported or unsafe directory path (reparse point or non-directory): ${directory}`);
    }
    return;
  }
  const parent = path.dirname(directory);
  await ensureDirectory(parent, createdPaths);
  await mkdir(directory);
  createdPaths.push(directory);
}

async function writeNewFile(filePath, content) {
  await writeFile(filePath, content, { encoding: "utf8", flag: "wx" });
}

async function replaceFile(filePath, content) {
  const tempPath = `${filePath}.ake-${process.pid}-${Date.now()}.tmp`;
  try {
    await writeFile(tempPath, content, { encoding: "utf8", flag: "wx" });
    await rename(tempPath, filePath);
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}

function powerShellLocationCommand(projectPath) {
  return `Set-Location -LiteralPath '${projectPath.replaceAll("'", "''")}'`;
}

export async function startProject({
  engineRoot = DEFAULT_ENGINE_ROOT,
  ask,
  output = () => {}
}) {
  if (typeof ask !== "function") throw new TypeError("An interactive prompt function is required.");
  const absoluteEngineRoot = path.resolve(engineRoot);
  await assertExistingDirectoryChain(absoluteEngineRoot);
  const workspaceRoot = path.dirname(absoluteEngineRoot);
  await assertExistingDirectoryChain(workspaceRoot);
  const serverPath = await assertEngineReady(absoluteEngineRoot);

  let projectName;
  while (!projectName) {
    const answer = (await ask("Project name (or q to cancel): ")).trim();
    if (answer.toLowerCase() === "q") return { status: "CANCELLED" };
    try {
      projectName = validateProjectName(answer);
    } catch (error) {
      output(`${error.message}\n`);
    }
  }

  const choices = new Map([
    ["1", "copilot"],
    ["2", "codex"],
    ["3", "claude"]
  ]);
  let selectedAgents;
  while (!selectedAgents) {
    const answer = (await ask(
      "Choose AI agents (comma-separated numbers):\n  1. GitHub Copilot\n  2. OpenAI Codex\n  3. Claude Code\n  4. All supported agents\n  q. Cancel\nAgents: "
    )).trim().toLowerCase();
    if (answer === "q") return { status: "CANCELLED" };
    const parts = answer.split(",").map((part) => part.trim());
    const all = parts.length === 1 && parts[0] === "4";
    const valid = all || (parts.length > 0 && parts.every((part) => choices.has(part)));
    if (!valid) {
      output("Choose 1, 2, 3, 4, or q.\n");
      continue;
    }
    selectedAgents = all ? ["copilot", "codex", "claude"] : [...new Set(parts.map((part) => choices.get(part)))];
  }

  const projectPath = path.join(workspaceRoot, projectName);
  if (normalizedPath(projectPath) === normalizedPath(absoluteEngineRoot)) {
    throw new Error("The project name cannot match the shared engine folder name.");
  }
  await assertDirectoryOrMissing(projectPath);
  const projectInfo = await inspectPath(projectPath);
  if (projectInfo && (projectInfo.isSymbolicLink() || !projectInfo.isDirectory())) {
    throw new Error(`The project path exists and is not a regular directory: ${projectPath}`);
  }

  const instructionFiles = [];
  if (selectedAgents.includes("codex")) instructionFiles.push({ path: path.join(projectPath, "AGENTS.md"), content: instructionContent("codex", projectPath, absoluteEngineRoot) });
  if (selectedAgents.includes("copilot")) instructionFiles.push({ path: path.join(projectPath, ".github", "copilot-instructions.md"), content: instructionContent("copilot", projectPath, absoluteEngineRoot) });
  if (selectedAgents.includes("claude")) instructionFiles.push({ path: path.join(projectPath, "CLAUDE.md"), content: instructionContent("claude", projectPath, absoluteEngineRoot) });

  const projectMcpEntry = makeMcpEntry(serverPath);
  const configPlans = [];
  if (selectedAgents.some((agent) => agent === "copilot" || agent === "claude")) {
    configPlans.push(await planJsonMcp(path.join(projectPath, ".mcp.json"), projectMcpEntry, ask));
  }
  if (selectedAgents.includes("codex")) {
    await assertDirectoryOrMissing(path.join(projectPath, ".codex"));
    configPlans.push(await planCodexMcp(path.join(projectPath, ".codex", "config.toml"), absoluteEngineRoot, serverPath, ask));
  }

  for (const file of instructionFiles) {
    await assertDirectoryOrMissing(path.dirname(file.path));
    await assertRegularFileOrMissing(file.path);
  }
  for (const plan of configPlans) {
    await assertDirectoryOrMissing(path.dirname(plan.filePath));
  }

  const createdPaths = [];
  const updatedPaths = [];
  const preservedPaths = [];
  const unchangedPaths = [];
  try {
    if (projectInfo) {
      const latestProject = await lstat(projectPath);
      if (latestProject.isSymbolicLink() || !latestProject.isDirectory()) throw new Error(`The project folder changed during setup: ${projectPath}`);
    } else {
      await mkdir(projectPath);
      createdPaths.push(projectPath);
    }

    for (const plan of configPlans) await assertUnchanged(plan.filePath, plan.snapshot);

    for (const file of instructionFiles) {
      await ensureDirectory(path.dirname(file.path), createdPaths);
      const info = await assertRegularFileOrMissing(file.path);
      if (info) {
        preservedPaths.push(file.path);
        continue;
      }
      await writeNewFile(file.path, file.content);
      createdPaths.push(file.path);
    }

    for (const plan of configPlans) {
      if (!plan.changed) {
        unchangedPaths.push(plan.filePath);
        continue;
      }
      await ensureDirectory(path.dirname(plan.filePath), createdPaths);
      await assertUnchanged(plan.filePath, plan.snapshot);
      if (plan.snapshot.exists) {
        await replaceFile(plan.filePath, plan.content);
        updatedPaths.push(plan.filePath);
      } else {
        await writeNewFile(plan.filePath, plan.content);
        createdPaths.push(plan.filePath);
      }
    }
  } catch (error) {
    const written = [...createdPaths, ...updatedPaths];
    const detail = written.length ? `\nFiles already created or updated (not rolled back):\n${written.map((item) => `  ${item}`).join("\n")}` : "\nNo project files were written.";
    throw new Error(`${error.message}${detail}`);
  }

  const result = {
    status: "CONFIGURED",
    projectName,
    projectPath,
    selectedAgents,
    sharedEngine: absoluteEngineRoot,
    mcpServerScript: serverPath,
    createdPaths,
    updatedPaths,
    preservedPaths,
    unchangedPaths,
    changeDirectoryCommand: powerShellLocationCommand(projectPath),
    hostConnection: "NOT_VERIFIED"
  };
  output(`\nProject created and configured: ${projectPath}\n`);
  output(`Shared engine: ${absoluteEngineRoot}\n`);
  output(`Agent configuration created or checked: ${configPlans.map((plan) => `${path.relative(projectPath, plan.filePath)} (${plan.status})`).join(", ")}\n`);
  if (preservedPaths.length) output(`Existing agent instruction files preserved: ${preservedPaths.map((item) => path.relative(projectPath, item)).join(", ")}\n`);
  output("Host recognition and live MCP connection have not been verified. Open this project in the selected agent and check its MCP tools.\n");
  output("To enter the project in PowerShell, run:\n");
  output(`${result.changeDirectoryCommand}\n`);
  return result;
}
