import { constants } from "node:fs";
import { lstat, open, opendir } from "node:fs/promises";
import path from "node:path";

const DEPENDENCY_GROUPS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
const WEAK_RUNTIME_GROUPS = ["devDependencies", "peerDependencies", "optionalDependencies"];
const SOURCE_EXTENSIONS = ["js", "jsx", "mjs", "cjs", "ts", "tsx", "mts", "cts"];
const SOURCE_ROOTS = ["src", "server", "app", "client", "backend", "api"];
const IGNORED_SOURCE_DIRECTORIES = new Set([
  ".git", ".next", ".nuxt", ".vite", "build", "coverage", "dist", "generated", "node_modules", "out", "target", "vendor"
]);
const MAX_SOURCE_DEPTH = 5;
const MAX_ENTRIES_PER_DIRECTORY = 2_000;
const MAX_SOURCE_ENTRIES = 10_000;
const BACKEND_ENTRY_NAMES = [
  ...SOURCE_EXTENSIONS.flatMap((extension) => [`server.${extension}`, `app.${extension}`]),
  ...SOURCE_ROOTS.flatMap((directory) => [
    ...SOURCE_EXTENSIONS.map((extension) => `${directory}/server.${extension}`),
    ...SOURCE_EXTENSIONS.map((extension) => `${directory}/app.${extension}`),
    ...SOURCE_EXTENSIONS.map((extension) => `${directory}/index.${extension}`)
  ]),
  ...SOURCE_EXTENSIONS.map((extension) => `src/server/index.${extension}`)
];
const VITE_CONFIG_NAMES = SOURCE_EXTENSIONS.map((extension) => `vite.config.${extension}`);
const BACKEND_CONFIG_NAMES = SOURCE_EXTENSIONS.flatMap((extension) => [
  `server.config.${extension}`,
  `express.config.${extension}`
]);
const PRINT_COMMANDS = new Set(["echo", "echo.", "printf", "write-host", "write-output"]);
const EXECUTABLE_SUFFIX = /\.(?:bat|cmd|exe|ps1)$/i;
const SOURCE_SUFFIX = /\.(?:js|jsx|mjs|cjs|ts|tsx|mts|cts)$/i;
const compareText = (left, right) => left < right ? -1 : left > right ? 1 : 0;

function confidenceReason(projectType, confidence) {
  if (confidence === "low") return "Evidence is insufficient or conflicting; no project type was guessed.";
  if (projectType === "mern") return "React, Express, and MongoDB/Mongoose are all declared as production dependencies.";
  if (projectType === "react-vite" && confidence === "high") return "Production React and Vite dependency or configuration evidence were observed.";
  if (projectType === "react-vite") return "Production React and a direct Vite script command were observed; the script was not executed.";
  if (projectType === "node-express") return "Production Express and a recognized backend entry point or command were observed.";
  if (projectType === "typescript" && confidence === "high") return "TypeScript source or a TypeScript configuration file was observed.";
  if (projectType === "typescript") return "TypeScript tooling was declared without direct source or configuration evidence.";
  if (projectType === "javascript" && confidence === "high") return "JavaScript source files were observed.";
  if (projectType === "javascript") return "The package declares JavaScript module mode without a source marker.";
  return "No supported classification has sufficient evidence.";
}

const result = (projectType, confidence, evidence = [], warnings = []) => ({
  projectType,
  confidence,
  confidenceReason: confidenceReason(projectType, confidence),
  evidence: [...new Set(evidence)].sort(),
  warnings: [...new Set(warnings)].sort()
});

function isNetworkStylePath(input) {
  // Check the unmodified input before path.resolve can normalize leading slashes.
  return /^(?:\\\\|\/\/)/.test(input);
}

function hasParentTraversal(input) {
  return /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(input);
}

function isDriveRelativePath(input) {
  return path.sep === "\\" && /^[A-Za-z]:(?![\\/])/.test(input);
}

function isAccessError(error) {
  return error.code === "EACCES" || error.code === "EPERM";
}

function isNoFollowUnsupported(error) {
  return ["EINVAL", "ENOTSUP", "EOPNOTSUPP"].includes(error.code);
}

function sameFileIdentity(left, right) {
  if (left.dev !== right.dev) return false;
  if (left.ino !== 0n && right.ino !== 0n) return left.ino === right.ino;
  return left.size === right.size && left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs;
}

function addPathWarning(warnings, status, relativePath) {
  if (status === "symlink") warnings.push(`Symlink path was not followed: ${relativePath}.`);
  if (status === "unreadable") warnings.push(`Path could not be inspected due to access restrictions: ${relativePath}.`);
}

async function inspectRelativePath(projectDirectory, relativePath, warnings) {
  const parts = relativePath === "." ? [] : relativePath.split(/[\\/]+/).filter(Boolean);
  let currentPath = projectDirectory;
  let info;

  for (let index = 0; index <= parts.length; index += 1) {
    if (index > 0) currentPath = path.join(currentPath, parts[index - 1]);
    try {
      info = await lstat(currentPath, { bigint: true });
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return { status: "missing" };
      if (isAccessError(error)) {
        addPathWarning(warnings, "unreadable", relativePath);
        return { status: "unreadable" };
      }
      throw error;
    }

    if (info.isSymbolicLink()) {
      addPathWarning(warnings, "symlink", relativePath);
      return { status: "symlink" };
    }
    if (index < parts.length && !info.isDirectory()) return { status: "missing" };
  }

  if (info.isFile()) return { status: "file", info };
  if (info.isDirectory()) return { status: "directory", info };
  return { status: "other", info };
}

async function inspectProjectPath(projectPath, warnings) {
  if (hasParentTraversal(projectPath)) {
    warnings.push("Project path contains a parent traversal component and was not inspected.");
    return { status: "unsafe" };
  }
  if (isDriveRelativePath(projectPath)) {
    warnings.push("Drive-relative project paths are ambiguous and were not inspected.");
    return { status: "unsafe" };
  }

  // Parent traversal is rejected above so path.resolve only removes harmless
  // current-directory components; existing path components are then lstat'd
  // one by one from the filesystem root before any project content is read.
  const absolutePath = path.resolve(projectPath);
  if (isNetworkStylePath(absolutePath)) {
    warnings.push("Network/UNC project paths are not allowed.");
    return { status: "unsafe" };
  }
  const root = path.parse(absolutePath).root;
  const parts = absolutePath.slice(root.length).split(/[\\/]+/).filter(Boolean);
  let currentPath = root;
  let currentInfo;

  try {
    currentInfo = await lstat(currentPath, { bigint: true });
    if (currentInfo.isSymbolicLink()) {
      warnings.push(`Symlinked project path component was not followed: ${currentPath}`);
      return { status: "symlink" };
    }
    for (const [index, part] of parts.entries()) {
      currentPath = path.join(currentPath, part);
      try {
        currentInfo = await lstat(currentPath, { bigint: true });
      } catch (error) {
        if (error.code === "ENOENT" || error.code === "ENOTDIR") return { status: "missing" };
        throw error;
      }
      if (currentInfo.isSymbolicLink()) {
        warnings.push(`Symlinked project path component was not followed: ${currentPath}`);
        warnings.push("Symlinked project roots are not followed.");
        return { status: "symlink" };
      }
      if (index < parts.length - 1 && !currentInfo.isDirectory()) return { status: "missing" };
    }
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return { status: "missing" };
    if (isAccessError(error)) {
      warnings.push("Project path could not be inspected due to access restrictions.");
      return { status: "unreadable" };
    }
    throw error;
  }

  return {
    status: currentInfo.isDirectory() ? "directory" : currentInfo.isFile() ? "file" : "other",
    path: absolutePath,
    info: currentInfo
  };
}

async function readPackageJson(projectDirectory, warnings) {
  const relativePath = "package.json";
  const beforeOpen = await inspectRelativePath(projectDirectory, relativePath, warnings);
  if (beforeOpen.status === "missing") return { status: "missing", value: null };
  if (beforeOpen.status !== "file") return { status: beforeOpen.status, value: null };

  const manifestPath = path.join(projectDirectory, relativePath);
  const noFollow = constants.O_NOFOLLOW || 0;
  let handle;
  try {
    try {
      handle = await open(manifestPath, constants.O_RDONLY | noFollow);
    } catch (error) {
      if (noFollow && isNoFollowUnsupported(error)) handle = await open(manifestPath, constants.O_RDONLY);
      else if (error.code === "ELOOP") {
        warnings.push("package.json became a symlink while it was being opened; it was not read.");
        return { status: "symlink", value: null };
      } else if (error.code === "ENOENT") {
        warnings.push("package.json changed while it was being inspected.");
        return { status: "changed", value: null };
      } else if (isAccessError(error)) {
        warnings.push("package.json could not be read due to access restrictions.");
        return { status: "unreadable", value: null };
      } else {
        throw error;
      }
    }

    const openedInfo = await handle.stat({ bigint: true });
    if (!openedInfo.isFile() || !sameFileIdentity(beforeOpen.info, openedInfo)) {
      warnings.push("package.json changed while it was being opened; its contents were not used.");
      return { status: "changed", value: null };
    }

    const content = await handle.readFile({ encoding: "utf8" });
    const afterRead = await inspectRelativePath(projectDirectory, relativePath, warnings);
    if (afterRead.status !== "file" || !sameFileIdentity(openedInfo, afterRead.info)) {
      warnings.push("package.json changed while it was being read; its contents were not used.");
      return { status: "changed", value: null };
    }

    try {
      const parsed = JSON.parse(content);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        warnings.push("package.json must contain a JSON object.");
        return { status: "malformed", value: null };
      }
      return { status: "ok", value: parsed };
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      warnings.push(`package.json is malformed JSON: ${error.message}`);
      return { status: "malformed", value: null };
    }
  } finally {
    await handle?.close();
  }
}

function dependencySections(packageJson, warnings) {
  const sections = new Map(DEPENDENCY_GROUPS.map((group) => [group, new Set()]));
  for (const group of DEPENDENCY_GROUPS) {
    const value = packageJson[group];
    if (value === undefined) continue;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      warnings.push(`package.json ${group} must be an object; that section was ignored.`);
      continue;
    }
    for (const name of Object.keys(value)) sections.get(group).add(name.toLowerCase());
  }
  return sections;
}

function dependencyEvidence(sections) {
  const evidence = [];
  for (const group of DEPENDENCY_GROUPS) {
    for (const name of [...sections.get(group)].sort()) {
      if (["react", "vite", "express", "mongodb", "mongoose", "typescript"].includes(name)) {
        evidence.push(`${group} dependency: ${name}`);
      }
    }
  }
  return evidence;
}

function groupsFor(sections, names) {
  const found = [];
  for (const group of DEPENDENCY_GROUPS) {
    if (names.some((name) => sections.get(group).has(name))) found.push(group);
  }
  return found;
}

function splitCommandSegments(command) {
  const segments = [];
  let segment = "";
  let quote = null;
  for (let index = 0; index < command.length; index += 1) {
    const character = command[index];
    if (quote) {
      segment += character;
      if (character === quote && command[index - 1] !== "\\") quote = null;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      segment += character;
      continue;
    }
    if (character === "&" || character === "|" || character === ";" || character === "\n") {
      if (segment.trim()) segments.push(segment.trim());
      segment = "";
      if ((character === "&" || character === "|") && command[index + 1] === character) index += 1;
      continue;
    }
    segment += character;
  }
  if (segment.trim()) segments.push(segment.trim());
  return quote ? [] : segments;
}

function tokenizeCommand(segment) {
  const tokens = [];
  let token = "";
  let quote = null;
  for (let index = 0; index < segment.length; index += 1) {
    const character = segment[index];
    if (quote) {
      if (character === quote && segment[index - 1] !== "\\") quote = null;
      else token += character;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
    } else if (/\s/.test(character)) {
      if (token) tokens.push(token);
      token = "";
    } else {
      token += character;
    }
  }
  if (quote) return [];
  if (token) tokens.push(token);
  return tokens;
}

function commandName(token) {
  const normalized = token.replaceAll("\\", "/").split("/").at(-1) || "";
  return normalized.replace(EXECUTABLE_SUFFIX, "").toLowerCase();
}

function skipAssignments(tokens, startIndex) {
  let index = startIndex;
  while (index < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=.*/.test(tokens[index])) index += 1;
  return index;
}

function unwrapCommand(tokens) {
  let index = skipAssignments(tokens, 0);
  while (index < tokens.length) {
    const executable = commandName(tokens[index] || "");
    if (!executable || PRINT_COMMANDS.has(executable)) return null;

    if (executable === "env" || executable === "cross-env" || executable === "cross-env-shell") {
      index = skipAssignments(tokens, index + 1);
      continue;
    }
    if (executable === "npx" || executable === "bunx") {
      index += 1;
      while (["--yes", "-y", "--no-install", "--quiet", "-q", "--"].includes(tokens[index])) index += 1;
      continue;
    }
    if (executable === "npm" && tokens[index + 1]?.toLowerCase() === "exec") {
      index += 2;
      while (tokens[index] === "--" || ["--yes", "-y"].includes(tokens[index])) index += 1;
      continue;
    }
    if (executable === "pnpm" && ["exec", "dlx"].includes(tokens[index + 1]?.toLowerCase())) {
      index += 2;
      continue;
    }
    if (executable === "yarn" && tokens[index + 1]?.toLowerCase() === "exec") {
      index += 2;
      continue;
    }
    return { executable, token: tokens[index] || "", tokens, index };
  }
  return null;
}

function viteCommandMatch(segment) {
  const tokens = tokenizeCommand(segment);
  if (!tokens.length) return null;
  const command = unwrapCommand(tokens);
  if (command?.executable !== "vite") return null;
  return `Vite executable ${JSON.stringify(command.token)}`;
}

function unwrapBackendCommand(tokens) {
  let index = skipAssignments(tokens, 0);
  while (index < tokens.length) {
    const executable = commandName(tokens[index] || "");
    if (!executable || PRINT_COMMANDS.has(executable)) return null;

    if (executable === "cross-env" || executable === "cross-env-shell" || executable === "env") {
      index += 1;
      if (executable === "env" && tokens[index]?.startsWith("-")) return null;
      index = skipAssignments(tokens, index);
      continue;
    }
    if (executable === "npx" || executable === "bunx") {
      index += 1;
      while (index < tokens.length) {
        if (["--yes", "-y", "--no-install", "--quiet", "-q"].includes(tokens[index])) index += 1;
        else if (tokens[index] === "--") {
          index += 1;
          break;
        } else if (tokens[index].startsWith("-")) return null;
        else break;
      }
      continue;
    }
    if (executable === "npm" && tokens[index + 1]?.toLowerCase() === "exec") {
      index += 2;
      while (["--yes", "-y"].includes(tokens[index])) index += 1;
      if (tokens[index] !== "--") return null;
      index += 1;
      continue;
    }
    if (executable === "pnpm" && tokens[index + 1]?.toLowerCase() === "exec") {
      index += 2;
      continue;
    }
    if (executable === "yarn" && tokens[index + 1]?.toLowerCase() === "exec") {
      index += 2;
      continue;
    }
    return { executable, token: tokens[index] || "", tokens, index };
  }
  return null;
}

function backendEntryMatch(segment) {
  const tokens = tokenizeCommand(segment);
  if (!tokens.length) return null;
  const command = unwrapBackendCommand(tokens);
  const runners = new Set(["node", "nodemon", "tsx", "ts-node", "bun", "deno"]);
  if (!runners.has(command?.executable)) return null;

  let targetIndex = command.index + 1;
  while (targetIndex < tokens.length) {
    const option = tokens[targetIndex];
    if (option === "--") {
      targetIndex += 1;
      break;
    }
    if (!option.startsWith("-")) break;

    // Options that exit without loading a script, evaluate another input, or
    // consume following arguments are rejected. Only known non-terminating,
    // valueless Node flags are accepted; other runner options remain uncertain.
    if (["-v", "--version", "-h", "--help", "-e", "--eval", "-p", "--print", "--check",
      "-r", "--require", "--import", "--loader", "--experimental-loader", "--conditions",
      "--watch-path", "--env-file"].includes(option)) return null;
    if (command.executable !== "node") return null;
    if (["--inspect", "--inspect-brk", "--inspect-wait", "--watch", "--no-warnings",
      "--trace-warnings", "--enable-source-maps", "--watch-preserve-output"].includes(option)
      || /^--(?:inspect|inspect-brk|inspect-wait)(?:=.+)$/.test(option)) {
      targetIndex += 1;
      continue;
    }
    return null;
  }
  const target = tokens[targetIndex];
  if (!target || !SOURCE_SUFFIX.test(target)) return null;
  const normalized = target.replaceAll("\\", "/").replace(/^\.\//, "");
  const pathParts = normalized.split("/");
  const basename = pathParts.at(-1).toLowerCase();
  const recognizedBasename = /^(?:server|app|index)\.(?:js|jsx|mjs|cjs|ts|tsx|mts|cts)$/.test(basename);
  const recognizedLocation = pathParts.length === 1
    || ["src", "server", "app", "client", "backend", "api"].includes(pathParts[0].toLowerCase());
  if (!recognizedBasename || !recognizedLocation) return null;
  return `backend entry command ${JSON.stringify(segment.trim())} (entry ${JSON.stringify(target)})`;
}

function matchingScriptEvidence(packageJson, matcher) {
  const scripts = packageJson.scripts;
  if (!scripts || typeof scripts !== "object" || Array.isArray(scripts)) return [];
  const evidence = [];
  for (const [name, command] of Object.entries(scripts).sort(([left], [right]) => compareText(left, right))) {
    if (typeof command !== "string") continue;
    for (const segment of splitCommandSegments(command)) {
      const match = matcher(segment);
      if (match) evidence.push(`package.json script ${JSON.stringify(name)} matched ${match}`);
    }
  }
  return evidence;
}

function sourceType(relativePath) {
  const extension = path.extname(relativePath).slice(1).toLowerCase();
  if (["ts", "tsx", "mts", "cts"].includes(extension)) return "typescript";
  if (["js", "jsx", "mjs", "cjs"].includes(extension)) return "javascript";
  return null;
}

async function collectSourceFiles(projectDirectory, warnings) {
  const files = [];
  let entriesSeen = 0;
  let limitReported = false;

  async function listDirectory(relativeDirectory) {
    const inspected = await inspectRelativePath(projectDirectory, relativeDirectory, warnings);
    if (inspected.status !== "directory") return [];
    try {
      const directory = await opendir(path.join(projectDirectory, relativeDirectory));
      const entries = [];
      for await (const entry of directory) {
        entries.push(entry);
        if (entries.length > MAX_ENTRIES_PER_DIRECTORY) {
          warnings.push(`Source scan skipped ${relativeDirectory}; it exceeds ${MAX_ENTRIES_PER_DIRECTORY} entries.`);
          return [];
        }
      }
      entries.sort((left, right) => compareText(left.name, right.name));
      return entries;
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return [];
      if (isAccessError(error)) {
        warnings.push(`Source directory could not be read due to access restrictions: ${relativeDirectory}.`);
        return [];
      }
      throw error;
    }
  }

  async function walk(relativeDirectory, depth) {
    if (depth > MAX_SOURCE_DEPTH) return;
    const entries = await listDirectory(relativeDirectory);
    for (const entry of entries) {
      entriesSeen += 1;
      if (entriesSeen > MAX_SOURCE_ENTRIES) {
        if (!limitReported) warnings.push(`Source scan capped at ${MAX_SOURCE_ENTRIES} entries.`);
        limitReported = true;
        return;
      }

      const relativePath = `${relativeDirectory}/${entry.name}`;
      if (entry.isFile()) {
        if (sourceType(relativePath)) files.push(relativePath);
        continue;
      }
      if (entry.isSymbolicLink()) {
        addPathWarning(warnings, "symlink", relativePath);
        continue;
      }
      if (!entry.isDirectory() || IGNORED_SOURCE_DIRECTORIES.has(entry.name.toLowerCase())) continue;
      await walk(relativePath, depth + 1);
      if (limitReported) return;
    }
  }

  // Inspect source files directly at the project root, then recurse only within
  // selected source roots. No arbitrary project directory is traversed.
  const rootEntries = await listDirectory(".");
  for (const entry of rootEntries) {
    entriesSeen += 1;
    if (entriesSeen > MAX_SOURCE_ENTRIES) {
      warnings.push(`Source scan capped at ${MAX_SOURCE_ENTRIES} entries.`);
      limitReported = true;
      break;
    }
    if (entry.isFile() && sourceType(entry.name)) files.push(entry.name);
    else if (entry.isSymbolicLink()) addPathWarning(warnings, "symlink", entry.name);
  }

  if (!limitReported) {
    for (const sourceRoot of SOURCE_ROOTS) {
      const inspected = await inspectRelativePath(projectDirectory, sourceRoot, warnings);
      if (inspected.status === "directory") await walk(sourceRoot, 0);
      if (limitReported) break;
    }
  }

  return [...new Set(files)].sort();
}

async function regularFileEvidence(projectDirectory, relativePath, label, warnings) {
  const inspected = await inspectRelativePath(projectDirectory, relativePath, warnings);
  return inspected.status === "file" ? `${label}: ${relativePath}` : null;
}

function sourceLanguageEvidence(files, sections, packageJson, typescriptScripts) {
  const typescriptFiles = files.filter((file) => sourceType(file) === "typescript");
  const javascriptFiles = files.filter((file) => sourceType(file) === "javascript");
  const evidence = [];
  if (typescriptFiles.length) evidence.push(`TypeScript source file: ${typescriptFiles[0]}`);
  if (javascriptFiles.length) evidence.push(`JavaScript source file: ${javascriptFiles[0]}`);
  if (sections.get("dependencies").has("typescript") || sections.get("devDependencies").has("typescript")) {
    evidence.push(...dependencyEvidence(sections).filter((item) => item.endsWith("dependency: typescript")));
  }
  if (packageJson.type === "module") evidence.push("package.json declares type: module");
  if (typescriptScripts.length) evidence.push(...typescriptScripts);
  return { typescriptFiles, javascriptFiles, evidence };
}

/**
 * Detects a supported project type from local metadata and bounded file markers.
 * Scripts are parsed as text only. UNC paths and symlinked roots/markers are
 * rejected or skipped. Existing path components are checked with lstat from
 * the filesystem root; path-based Node APIs leave a TOCTOU window if a checked
 * component is replaced before later access. O_NOFOLLOW and file identity checks
 * protect package.json where supported. Directory enumeration cannot be made
 * race-free portably with path-based Node APIs. Network filesystems mounted
 * under local-looking paths (including mapped drives) are not reliably
 * distinguishable using portable Node built-ins; callers must supply a local
 * project path. Monorepos are out of scope.
 */
export async function detectProjectType(projectPath) {
  if (typeof projectPath !== "string" || projectPath.trim() === "") {
    throw new TypeError("projectPath must be a non-empty path string.");
  }
  if (isNetworkStylePath(projectPath)) {
    return result("unknown", "low", [], ["Network/UNC project paths are not allowed."]);
  }

  const warnings = [];
  const inspectedPath = await inspectProjectPath(projectPath, warnings);
  if (inspectedPath.status === "missing") {
    warnings.push("Project directory does not exist.");
    return result("unknown", "low", [], warnings);
  }
  if (inspectedPath.status === "unsafe" || inspectedPath.status === "symlink" || inspectedPath.status === "unreadable") {
    return result("unknown", "low", [], warnings);
  }
  if (inspectedPath.status !== "directory") {
    warnings.push("Project path is not a directory.");
    return result("unknown", "low", [], warnings);
  }
  const projectDirectory = inspectedPath.path;

  const manifest = await readPackageJson(projectDirectory, warnings);
  if (manifest.status !== "ok" && manifest.status !== "missing") {
    if (manifest.status === "directory" || manifest.status === "other") {
      warnings.push("package.json exists but is not a regular file.");
    }
    return result("unknown", "low", [], warnings);
  }
  const packageJson = manifest.value;
  if (!packageJson) warnings.push("package.json is missing; classification uses file/configuration evidence only.");

  const sections = dependencySections(packageJson || {}, warnings);
  const allDependencies = new Set(DEPENDENCY_GROUPS.flatMap((group) => [...sections.get(group)]));
  const hasRuntimeReact = sections.get("dependencies").has("react");
  const hasRuntimeExpress = sections.get("dependencies").has("express");
  const hasRuntimeMongo = sections.get("dependencies").has("mongodb") || sections.get("dependencies").has("mongoose");
  const hasViteTooling = sections.get("dependencies").has("vite") || sections.get("devDependencies").has("vite");
  const hasAnyReact = allDependencies.has("react");
  const hasAnyExpress = allDependencies.has("express");
  const hasAnyMongo = allDependencies.has("mongodb") || allDependencies.has("mongoose");
  const evidence = dependencyEvidence(sections);

  const files = await collectSourceFiles(projectDirectory, warnings);
  const viteConfigs = [];
  for (const name of VITE_CONFIG_NAMES) {
    const item = await regularFileEvidence(projectDirectory, name, "Vite configuration file", warnings);
    if (item) viteConfigs.push(item);
  }
  const viteScripts = packageJson ? matchingScriptEvidence(packageJson, viteCommandMatch) : [];
  const viteEvidence = [...viteConfigs, ...viteScripts];
  if (hasViteTooling) viteEvidence.push(...dependencyEvidence(sections).filter((item) => item.endsWith("dependency: vite")));

  const backendFiles = [];
  for (const relativePath of BACKEND_ENTRY_NAMES) {
    const item = await regularFileEvidence(projectDirectory, relativePath, "backend entry point", warnings);
    if (item) backendFiles.push(item);
  }
  for (const relativePath of BACKEND_CONFIG_NAMES) {
    const item = await regularFileEvidence(projectDirectory, relativePath, "backend configuration file", warnings);
    if (item) backendFiles.push(item);
  }
  const backendScripts = packageJson ? matchingScriptEvidence(packageJson, backendEntryMatch) : [];
  const backendEvidence = [...backendFiles, ...backendScripts];

  const typescriptScripts = packageJson
    ? matchingScriptEvidence(packageJson, (segment) => {
      const command = unwrapCommand(tokenizeCommand(segment));
      return command?.executable === "tsc" || command?.executable === "tsx" || command?.executable === "ts-node"
        ? `TypeScript executable ${JSON.stringify(command.token)}`
        : null;
    })
    : [];
  const hasTsConfig = (await regularFileEvidence(projectDirectory, "tsconfig.json", "TypeScript configuration file", warnings)) !== null;
  const language = sourceLanguageEvidence(files, sections, packageJson || {}, typescriptScripts);
  if (hasTsConfig) language.evidence.push("TypeScript configuration file: tsconfig.json");
  evidence.push(...language.evidence, ...viteEvidence, ...backendEvidence);

  const allRuntimeStack = hasRuntimeReact && hasRuntimeExpress && hasRuntimeMongo;
  const partialMernStack = hasAnyReact && hasAnyExpress && hasAnyMongo && !allRuntimeStack;
  if (allRuntimeStack) return result("mern", "high", evidence, warnings);
  if (partialMernStack) {
    warnings.push("React, Express, and MongoDB signals are split across dependency sections; MERN is not established.");
    return result("ambiguous", "low", evidence, warnings);
  }
  if (hasAnyReact && hasAnyExpress) {
    warnings.push("React and Express signals coexist without complete production MERN evidence; project type is ambiguous.");
    return result("ambiguous", "low", evidence, warnings);
  }
  if (hasAnyReact && hasAnyMongo && !hasAnyExpress) {
    warnings.push("React and MongoDB signals are present without Express evidence; no supported full-stack type is established.");
    return result("ambiguous", "low", evidence, warnings);
  }

  const weakReact = groupsFor(sections, ["react"]).some((group) => WEAK_RUNTIME_GROUPS.includes(group));
  const weakExpress = groupsFor(sections, ["express"]).some((group) => WEAK_RUNTIME_GROUPS.includes(group));
  const weakMongo = groupsFor(sections, ["mongodb", "mongoose"]).some((group) => WEAK_RUNTIME_GROUPS.includes(group));
  if (hasRuntimeReact && weakExpress || hasRuntimeReact && weakMongo || hasRuntimeExpress && weakReact || hasRuntimeExpress && weakMongo) {
    warnings.push("Runtime framework evidence conflicts with non-production or optional framework declarations.");
    return result("ambiguous", "low", evidence, warnings);
  }

  if (hasRuntimeReact && (hasViteTooling || viteConfigs.length || viteScripts.length) && !weakExpress && !weakMongo) {
    if (backendEvidence.length > 0) {
      warnings.push("React/Vite evidence coexists with backend entry evidence but without a complete supported full-stack type.");
      return result("ambiguous", "low", evidence, warnings);
    }
    return result("react-vite", hasViteTooling || viteConfigs.length ? "high" : "medium", evidence, warnings);
  }
  if (hasAnyReact && !hasRuntimeReact) {
    warnings.push("React appears only outside production dependencies; React project type is not established.");
    return result("ambiguous", "low", evidence, warnings);
  }
  if (hasAnyReact && !hasViteTooling && viteConfigs.length === 0 && viteScripts.length === 0) {
    warnings.push("React evidence is present without credible Vite evidence.");
    return result("ambiguous", "low", evidence, warnings);
  }

  if (hasRuntimeExpress && backendEvidence.length > 0 && !weakReact && !weakMongo) {
    return result("node-express", "high", evidence, warnings);
  }
  if (hasAnyExpress) {
    warnings.push("Express evidence is not sufficient to establish a production Node/Express backend.");
    return result("ambiguous", "low", evidence, warnings);
  }

  if (language.typescriptFiles.length || hasTsConfig) {
    return result("typescript", "high", evidence, warnings);
  }
  const hasTypeScriptTooling = sections.get("dependencies").has("typescript")
    || sections.get("devDependencies").has("typescript")
    || typescriptScripts.length > 0;
  if (hasTypeScriptTooling && language.javascriptFiles.length) {
    warnings.push("TypeScript tooling is present, but only JavaScript source was found; language classification is ambiguous.");
    return result("ambiguous", "low", evidence, warnings);
  }
  if (hasTypeScriptTooling) return result("typescript", "medium", evidence, warnings);
  if (language.javascriptFiles.length || packageJson?.type === "module") {
    return result("javascript", language.javascriptFiles.length ? "high" : "medium", evidence, warnings);
  }
  if (packageJson) warnings.push("package.json contains no decisive supported project-type evidence.");
  if (viteEvidence.length) warnings.push("Vite evidence is present without credible React evidence.");
  return result("unknown", "low", evidence, warnings);
}
