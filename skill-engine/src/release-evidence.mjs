import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { lstat, readFile, readdir, readlink, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  inspectRepositoryPath,
  normalizeRepositoryRelativePath
} from "./repository-path.mjs";

export const DISTRIBUTION_MANIFEST_PATH = "06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json";
export const INTEGRITY_MANIFEST_PATH = "RELEASE-INTEGRITY-MANIFEST.json";
export const RELEASE_FINGERPRINT_ALGORITHM = "sha256:length-framed-posix-path-and-raw-file-bytes:v2";
export const RELEASE_FINGERPRINT_EXCLUSIONS = [
  "**/.git/**",
  "**/node_modules/**",
  "**/.knowledge-updater/**",
  "**/.ai-skills-brain/**",
  DISTRIBUTION_MANIFEST_PATH,
  INTEGRITY_MANIFEST_PATH
];
export const RELEASE_FINGERPRINT_EXCLUSION_DETAILS = [
  { path: "**/.git/**", reason: "Version-control internals are not release source files." },
  { path: "**/node_modules/**", reason: "Installed dependencies are represented by a separate locked dependency fingerprint." },
  { path: "**/.knowledge-updater/**", reason: "Local knowledge search cache is not release source." },
  { path: "**/.ai-skills-brain/**", reason: "Local knowledge graph cache is not release source." },
  { path: DISTRIBUTION_MANIFEST_PATH, reason: "Generated distribution inventory is checked separately." },
  { path: INTEGRITY_MANIFEST_PATH, reason: "Generated integrity evidence is excluded to avoid self-reference." }
];
export const INTEGRITY_CHECK_COMMAND = "node scripts/generate-release-integrity.mjs --check";
export const POST_COMMIT_EVIDENCE_FORMAT = "agent-knowledge-engine-post-commit-validation";
export const POST_COMMIT_EVIDENCE_VERSION = 1;
export const RELEASE_PAYLOAD_FINGERPRINT_ALGORITHM = "sha256:length-framed-release-payload-v1";
export const REQUIRED_VALIDATION_COMMANDS = new Set([
  "node --test --test-name-pattern='approval-record-inventory|approval-record-permission-test|repository-inventory|host-root-conflict' skill-engine/test/skill-engine.test.mjs",
  "node --test skill-engine/test/release-tooling.test.mjs skill-engine/test/approved-skill-baseline.test.mjs",
  "npm test",
  "npm run check",
  "node --check scripts/generate-release-integrity.mjs",
  "node --check scripts/run-release-validation.mjs",
  "node scripts/validate-knowledge.mjs",
  "node scripts/validate-agent-skill-discovery.mjs",
  "npm run validate",
  INTEGRITY_CHECK_COMMAND,
  "git diff --check"
]);
export const OPTIONAL_VALIDATION_COMMANDS = new Set();
const focusedInventoryPattern =
  "approval-record-inventory|approval-record-permission-test|repository-inventory|host-root-conflict";
export const VALIDATION_COMMAND_SPECS = new Map([
  [[...REQUIRED_VALIDATION_COMMANDS][0], {
    executable: "node",
    args: ["--test", `--test-name-pattern=${focusedInventoryPattern}`, "skill-engine/test/skill-engine.test.mjs"]
  }],
  ["node --test skill-engine/test/release-tooling.test.mjs skill-engine/test/approved-skill-baseline.test.mjs", {
    executable: "node",
    args: ["--test", "skill-engine/test/release-tooling.test.mjs", "skill-engine/test/approved-skill-baseline.test.mjs"]
  }],
  ["npm test", { executable: "npm", args: ["test"] }],
  ["npm run check", { executable: "npm", args: ["run", "check"] }],
  ["node --check scripts/generate-release-integrity.mjs", {
    executable: "node",
    args: ["--check", "scripts/generate-release-integrity.mjs"]
  }],
  ["node --check scripts/run-release-validation.mjs", {
    executable: "node",
    args: ["--check", "scripts/run-release-validation.mjs"]
  }],
  ["node scripts/validate-knowledge.mjs", {
    executable: "node",
    args: ["scripts/validate-knowledge.mjs"]
  }],
  ["node scripts/validate-agent-skill-discovery.mjs", {
    executable: "node",
    args: ["scripts/validate-agent-skill-discovery.mjs"]
  }],
  ["git diff --check", { executable: "git", args: ["diff", "--check"] }],
  [INTEGRITY_CHECK_COMMAND, {
    executable: "node",
    args: ["scripts/generate-release-integrity.mjs", "--check"]
  }],
  ["npm run validate", { executable: "npm", args: ["run", "validate"] }]
]);

const ignoredDirectoryNames = new Set([
  ".git",
  "node_modules",
  ".knowledge-updater",
  ".ai-skills-brain"
]);
const dependencyFingerprintAlgorithm = "sha256:length-framed-locked-dependency-files:v1";
const textTestCommands = new Set(["npm test", ...[...REQUIRED_VALIDATION_COMMANDS].filter((value) =>
  value.startsWith("node --test "))]);
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const runnerOwnedResults = new WeakMap();
const runnerOwnedRuns = new WeakMap();
const runnerOwnedArtifacts = new WeakMap();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoTimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function updateFramed(hash, bytes) {
  hash.update(String(bytes.byteLength));
  hash.update(":");
  hash.update(bytes);
}

async function walkFiles(root, relativeDirectory = "") {
  const directory = relativeDirectory
    ? path.join(root, ...relativeDirectory.split("/"))
    : root;
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    if (ignoredDirectoryNames.has(entry.name)) continue;
    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;
    if (entry.isDirectory()) {
      files.push(...await walkFiles(root, relativePath));
    } else {
      const info = await lstat(path.join(directory, entry.name));
      if (info.isFile() || info.isSymbolicLink()) files.push(relativePath);
    }
  }
  return files;
}

export async function discoverRegularFiles(root, { excludedPaths = [] } = {}) {
  const files = await walkFiles(root);
  const regularFiles = [];
  for (const relativePath of files) {
    if (excludedPaths.includes(relativePath)) continue;
    normalizeRepositoryRelativePath(relativePath);
    const info = await lstat(path.join(root, ...relativePath.split("/")));
    if (info.isFile()) regularFiles.push(relativePath);
  }
  return regularFiles.sort();
}

export async function discoverTrackedRegularFiles(root, { excludedPaths = [] } = {}) {
  const output = execFileSync("git", ["ls-tree", "-r", "--name-only", "-z", "HEAD"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"]
  });
  const trackedPaths = output.toString("utf8").split("\0").filter(Boolean);
  const regularFiles = [];
  for (const relativePath of trackedPaths) {
    if (excludedPaths.includes(relativePath)) continue;
    normalizeRepositoryRelativePath(relativePath);
    let info;
    try {
      ({ info } = await inspectRepositoryPath(root, relativePath));
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error(`Committed repository file is missing from the working tree: ${relativePath}`);
      }
      throw error;
    }
    if (info.isSymbolicLink() || !info.isFile()) {
      throw new Error(`Committed repository path is not a regular file: ${relativePath}`);
    }
    regularFiles.push(relativePath);
  }
  return regularFiles.sort();
}

export async function computeWorkingTreeFingerprint(root) {
  const files = (await walkFiles(root))
    .filter((relativePath) => !RELEASE_FINGERPRINT_EXCLUSIONS.includes(relativePath))
    .sort();
  const hash = createHash("sha256");
  hash.update(`${RELEASE_FINGERPRINT_ALGORITHM}\n`, "utf8");
  for (const relativePath of files) {
    normalizeRepositoryRelativePath(relativePath);
    const absolutePath = path.join(root, ...relativePath.split("/"));
    const info = await lstat(absolutePath);
    const relativeBytes = Buffer.from(relativePath, "utf8");
    updateFramed(hash, relativeBytes);
    if (info.isSymbolicLink()) {
      hash.update("L");
      updateFramed(hash, Buffer.from(await readlink(absolutePath), "utf8"));
    } else if (info.isFile()) {
      hash.update("F");
      updateFramed(hash, await readFile(absolutePath));
    } else {
      throw new Error(`Working-tree fingerprint encountered a non-file entry: ${relativePath}`);
    }
  }
  return hash.digest("hex");
}

export async function computeDependencyStateFingerprint(root) {
  const lockPath = path.join(root, "package-lock.json");
  const lockBytes = await readFile(lockPath);
  const lockHash = createHash("sha256").update(lockBytes).digest("hex");
  const lock = JSON.parse(lockBytes.toString("utf8"));
  const lockedModules = Object.entries(lock.packages || {})
    .filter(([packagePath]) => packagePath.startsWith("node_modules/"))
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  const packages = lockedModules.filter(([, entry]) => entry?.link !== true);
  const workspaceLinks = lockedModules.filter(([, entry]) => entry?.link === true);
  if (!packages.length) throw new Error("package-lock.json contains no integrity-pinned registry dependencies.");
  const nodeModulesInfo = await inspectRepositoryPath(root, "node_modules");
  if (!nodeModulesInfo.info.isDirectory()) {
    throw new Error("Installed node_modules path is not a regular directory.");
  }
  for (const [packagePath, entry] of packages) {
    if (typeof entry?.resolved !== "string" ||
        !/^https:\/\/registry\.npmjs\.org\//.test(entry.resolved) ||
        typeof entry.integrity !== "string" ||
        typeof entry.version !== "string") {
      throw new Error(`Locked dependency is unsupported or lacks integrity metadata: ${packagePath}`);
    }
  }

  const dependencyDetails = [];
  const workspaceDetails = [];
  const hash = createHash("sha256");
  hash.update(`${dependencyFingerprintAlgorithm}\n`, "utf8");
  updateFramed(hash, Buffer.from(lockHash, "ascii"));

  for (const [packagePath, lockEntry] of workspaceLinks) {
    normalizeRepositoryRelativePath(packagePath);
    if (typeof lockEntry.resolved !== "string") {
      throw new Error(`Workspace dependency has no resolved source path: ${packagePath}`);
    }
    normalizeRepositoryRelativePath(lockEntry.resolved);
    const linkPath = path.join(root, ...packagePath.split("/"));
    const sourcePath = path.resolve(root, ...lockEntry.resolved.split("/"));
    const sourceInspection = await inspectRepositoryPath(root, lockEntry.resolved);
    const sourceRelative = path.relative(path.resolve(root), sourcePath);
    if (!sourceRelative || sourceRelative === ".." ||
        sourceRelative.startsWith(`..${path.sep}`) || path.isAbsolute(sourceRelative)) {
      throw new Error(`Workspace dependency resolves outside the repository: ${packagePath}`);
    }
    const linkInfo = await lstat(linkPath);
    const sourceInfo = sourceInspection.info;
    if (!linkInfo.isSymbolicLink() || !sourceInfo.isDirectory()) {
      throw new Error(`Workspace dependency link is missing or invalid: ${packagePath}`);
    }
    const actualTarget = path.resolve(path.dirname(linkPath), await readlink(linkPath));
    const normalizedActualTarget = process.platform === "win32"
      ? actualTarget.toLowerCase()
      : actualTarget;
    const normalizedSourcePath = process.platform === "win32"
      ? sourcePath.toLowerCase()
      : sourcePath;
    if (normalizedActualTarget !== normalizedSourcePath) {
      throw new Error(`Workspace dependency link target does not match package-lock.json: ${packagePath}`);
    }
    updateFramed(hash, Buffer.from(packagePath, "utf8"));
    updateFramed(hash, Buffer.from(`workspace:${lockEntry.resolved}`, "utf8"));
    workspaceDetails.push({
      name: packagePath.slice("node_modules/".length),
      resolved: lockEntry.resolved
    });
  }

  for (const [packagePath, lockEntry] of packages) {
    normalizeRepositoryRelativePath(packagePath);
    const packageRoot = path.join(root, ...packagePath.split("/"));
    const rootInfo = await lstat(packageRoot);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
      throw new Error(`Locked dependency is not installed as a regular directory: ${packagePath}`);
    }
    updateFramed(hash, Buffer.from(packagePath, "utf8"));
    updateFramed(hash, Buffer.from(`${lockEntry.version}\n${lockEntry.resolved}\n${lockEntry.integrity}`, "utf8"));
    const files = [];
    const walk = async (relativeDirectory) => {
      const absoluteDirectory = path.join(root, ...relativeDirectory.split("/"));
      const entries = await readdir(absoluteDirectory, { withFileTypes: true });
      for (const entry of entries.sort((left, right) =>
        left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
        if (entry.name === "node_modules") continue;
        const relativePath = `${relativeDirectory}/${entry.name}`;
        normalizeRepositoryRelativePath(relativePath);
        const absolutePath = path.join(root, ...relativePath.split("/"));
        const info = await lstat(absolutePath);
        if (info.isSymbolicLink()) {
          throw new Error(`Locked dependency contains a symbolic link: ${relativePath}`);
        }
        if (info.isDirectory()) await walk(relativePath);
        else if (info.isFile()) files.push(relativePath);
        else throw new Error(`Locked dependency contains a non-regular entry: ${relativePath}`);
      }
    };
    await walk(packagePath);
    files.sort();
    for (const relativePath of files) {
      const bytes = await readFile(path.join(root, ...relativePath.split("/")));
      updateFramed(hash, Buffer.from(relativePath, "utf8"));
      updateFramed(hash, bytes);
    }
    dependencyDetails.push({
      name: packagePath.slice("node_modules/".length),
      version: lockEntry.version,
      resolved: lockEntry.resolved,
      integrity: lockEntry.integrity,
      file_count: files.length
    });
  }
  return {
    algorithm: dependencyFingerprintAlgorithm,
    fingerprint: hash.digest("hex"),
    package_lock_sha256: lockHash,
    workspace_links: workspaceDetails,
    packages: dependencyDetails
  };
}

export async function getCurrentSourceState(root) {
  const sourceRevision = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  }).trim();
  if (!/^[a-f0-9]{40,64}$/.test(sourceRevision)) {
    throw new Error("Unable to determine the current Git source revision.");
  }
  const [fingerprint, dependencyState] = await Promise.all([
    computeWorkingTreeFingerprint(root),
    computeDependencyStateFingerprint(root)
  ]);
  const [verificationFingerprint, verificationDependencyState] = await Promise.all([
    computeWorkingTreeFingerprint(root),
    computeDependencyStateFingerprint(root)
  ]);
  if (fingerprint !== verificationFingerprint ||
      dependencyState.fingerprint !== verificationDependencyState.fingerprint) {
    throw new Error("Source or dependency state changed while its validation fingerprint was being captured.");
  }
  return {
    sourceRevision,
    fingerprint,
    dependencyStateFingerprint: dependencyState.fingerprint,
    dependencyState
  };
}

export async function getCurrentToolState(root, dependencyState) {
  const npmVersion = process.platform === "win32"
    ? execFileSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "npm --version"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim()
    : execFileSync("npm", ["--version"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
  const gitVersion = execFileSync("git", ["--version"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  }).trim();
  const npmExecutable = process.platform === "win32"
    ? execFileSync("where.exe", ["npm.cmd"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).split(/\r?\n/).find(Boolean)
    : execFileSync("which", ["npm"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
  const gitExecutable = process.platform === "win32"
    ? execFileSync("where.exe", ["git.exe"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).split(/\r?\n/).find(Boolean)
    : execFileSync("which", ["git"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
  if (!npmExecutable || !gitExecutable) {
    throw new Error("Unable to resolve npm and Git executables for validation evidence.");
  }
  const [nodeBytes, npmBytes, gitBytes] = await Promise.all([
    readFile(process.execPath),
    readFile(npmExecutable),
    readFile(gitExecutable)
  ]);
  return {
    tool_versions: {
      node: process.version,
      npm: npmVersion,
      git: gitVersion
    },
    environment: {
      platform: process.platform,
      architecture: process.arch,
      node_executable_sha256: createHash("sha256").update(nodeBytes).digest("hex"),
      npm_executable_sha256: createHash("sha256").update(npmBytes).digest("hex"),
      git_executable_sha256: createHash("sha256").update(gitBytes).digest("hex"),
      package_lock_sha256: dependencyState.package_lock_sha256,
      dependency_state_fingerprint: dependencyState.fingerprint
    }
  };
}

function recordedState(state) {
  return {
    source_revision: state.sourceRevision,
    working_tree_fingerprint: state.fingerprint,
    dependency_state_fingerprint: state.dependencyStateFingerprint
  };
}

function sameRecordedState(left, right) {
  return left?.source_revision === right?.source_revision &&
    left?.working_tree_fingerprint === right?.working_tree_fingerprint &&
    left?.dependency_state_fingerprint === right?.dependency_state_fingerprint;
}

export function parseTestSummary(output) {
  const counts = { tests: 0, passed: 0, failed: 0, skipped: 0, cancelled: 0, todo: 0 };
  const names = {
    tests: "tests",
    pass: "passed",
    fail: "failed",
    skipped: "skipped",
    cancelled: "cancelled",
    todo: "todo"
  };
  let matches = 0;
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:ℹ|#)\s*(tests|pass|fail|skipped|cancelled|todo)\s+(\d+)\s*$/);
    if (!match) continue;
    counts[names[match[1]]] += Number(match[2]);
    matches += 1;
  }
  if (!matches || counts.tests !== counts.passed + counts.failed + counts.skipped +
      counts.cancelled + counts.todo) {
    return { counts: null, error: "Could not parse a complete, internally consistent Node test summary." };
  }
  return { counts, error: null };
}

function invocationFor(executable, args) {
  if (executable === "node") return { file: process.execPath, args };
  if (executable === "git") return { file: "git", args };
  if (executable === "npm" && process.platform === "win32") {
    return {
      file: process.env.ComSpec || "cmd.exe",
      args: ["/d", "/s", "/c", ["npm", ...args].join(" ")]
    };
  }
  return { file: executable, args };
}

function captureProcess(executable, args, root) {
  const invocation = invocationFor(executable, args);
  return new Promise((resolve) => {
    const stdout = [];
    const stderr = [];
    let launchError = null;
    const child = spawn(invocation.file, invocation.args, {
      cwd: root,
      env: { ...process.env, CI: "1", NO_COLOR: "1", FORCE_COLOR: "0" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
    child.stdout.on("data", (chunk) => stdout.push(Buffer.from(chunk)));
    child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk)));
    child.on("error", (error) => { launchError = error.message; });
    child.on("close", (code, signal) => resolve({
      exitCode: code,
      signal,
      launchError,
      stdout: Buffer.concat(stdout),
      stderr: Buffer.concat(stderr)
    }));
  });
}

function expectedResultStatus(result) {
  if (result.exit_code !== 0 || result.launch_error || result.source_state_error ||
      !sameRecordedState(result.source_state_before, result.source_state_after)) return "FAIL";
  if (!textTestCommands.has(result.command)) return "PASS";
  const summary = parseTestSummary(
    `${Buffer.from(result.stdout_base64, "base64").toString("utf8")}\n` +
    Buffer.from(result.stderr_base64, "base64").toString("utf8")
  );
  if (!summary.counts || summary.counts.tests < 1 || summary.counts.failed > 0) return "FAIL";
  return summary.counts.skipped > 0 || summary.counts.cancelled > 0 || summary.counts.todo > 0
    ? "PASS_WITH_SKIPS"
    : "PASS";
}

export async function executeValidationCommand(command, {
  root = repositoryRoot,
  runId = randomUUID(),
  expectedSourceState
} = {}) {
  const specification = VALIDATION_COMMAND_SPECS.get(command);
  if (!specification) throw new Error(`Unsupported release validation command: ${command}`);
  const startedAt = new Date();
  const before = recordedState(await getCurrentSourceState(root));
  const captured = await captureProcess(specification.executable, specification.args, root);
  const after = recordedState(await getCurrentSourceState(root));
  const completedAt = new Date();
  const result = {
    run_id: runId,
    execution_id: randomUUID(),
    command,
    executable: specification.executable,
    args: specification.args,
    cwd: "repository-root",
    exit_code: captured.exitCode,
    started_at: startedAt.toISOString(),
    completed_at: completedAt.toISOString(),
    duration_ms: Math.max(0, completedAt.getTime() - startedAt.getTime()),
    source_state_before: before,
    source_state_after: after,
    stdout_base64: captured.stdout.toString("base64"),
    stderr_base64: captured.stderr.toString("base64"),
    stdout_sha256: createHash("sha256").update(captured.stdout).digest("hex"),
    stderr_sha256: createHash("sha256").update(captured.stderr).digest("hex"),
    stdout_bytes: captured.stdout.byteLength,
    stderr_bytes: captured.stderr.byteLength
  };
  if (captured.signal) result.signal = captured.signal;
  if (captured.launchError) result.launch_error = captured.launchError;
  if (expectedSourceState && (!sameRecordedState(before, recordedState(expectedSourceState)) ||
      !sameRecordedState(after, recordedState(expectedSourceState)))) {
    result.source_state_error = "Source or locked dependency state changed while validation was running.";
  }
  if (textTestCommands.has(command)) {
    const summary = parseTestSummary(
      `${captured.stdout.toString("utf8")}\n${captured.stderr.toString("utf8")}`
    );
    if (summary.counts) Object.assign(result, summary.counts);
    else result.summary_error = summary.error;
  }
  result.status = expectedResultStatus(result);
  runnerOwnedResults.set(result, JSON.stringify(result));
  return result;
}

export async function executeValidationRun(root = repositoryRoot) {
  const runId = randomUUID();
  const startedAt = new Date();
  const sourceStateBefore = await getCurrentSourceState(root);
  const toolStateBefore = await getCurrentToolState(root, sourceStateBefore.dependencyState);
  const results = [];
  for (const command of VALIDATION_COMMAND_SPECS.keys()) {
    results.push(await executeValidationCommand(command, { root, runId, expectedSourceState: sourceStateBefore }));
  }
  const sourceStateAfter = await getCurrentSourceState(root);
  const toolStateAfter = await getCurrentToolState(root, sourceStateAfter.dependencyState);
  const run = {
    run_id: runId,
    started_at: startedAt.toISOString(),
    recorded_at: new Date().toISOString(),
    source_state_before: recordedState(sourceStateBefore),
    source_state_after: recordedState(sourceStateAfter),
    dependency_state: sourceStateBefore.dependencyState,
    tool_state_before: toolStateBefore,
    tool_state_after: toolStateAfter,
    results
  };
  runnerOwnedRuns.set(run, JSON.stringify(run));
  return run;
}

export function assertValidationResultPassed(result) {
  if (!result || runnerOwnedResults.get(result) !== JSON.stringify(result)) {
    throw new Error("Validation result was not produced intact by this process's trusted release runner.");
  }
  if (!REQUIRED_VALIDATION_COMMANDS.has(result.command) ||
      result.status === "FAIL" || result.exit_code !== 0 ||
      expectedResultStatus(result) !== result.status) {
    throw new Error(`Release validation did not pass: ${result.command}`);
  }
}

export function assertValidationPassed(run) {
  if (!run || runnerOwnedRuns.get(run) !== JSON.stringify(run)) {
    throw new Error("Validation results were not produced by this process's trusted release runner.");
  }
  const seen = new Set();
  for (const result of run.results) {
    if (!runnerOwnedResults.has(result) || runnerOwnedResults.get(result) !== JSON.stringify(result) ||
        result.run_id !== run.run_id ||
        seen.has(result.command) || !REQUIRED_VALIDATION_COMMANDS.has(result.command)) {
      throw new Error("Validation run contains an untrusted, duplicate, or unsupported command result.");
    }
    seen.add(result.command);
  }
  const missing = [...REQUIRED_VALIDATION_COMMANDS].filter((command) => !seen.has(command));
  if (missing.length) {
    throw new Error(`Validation run is incomplete; missing: ${missing.join(", ")}`);
  }
  const failures = run.results.filter((result) => result.status === "FAIL" ||
    result.exit_code !== 0 || expectedResultStatus(result) !== result.status);
  if (failures.length || !sameRecordedState(run.source_state_before, run.source_state_after) ||
      JSON.stringify(run.tool_state_before) !== JSON.stringify(run.tool_state_after)) {
    const commands = failures.map(({ command }) => command);
    if (!sameRecordedState(run.source_state_before, run.source_state_after)) commands.push("source-state");
    if (JSON.stringify(run.tool_state_before) !== JSON.stringify(run.tool_state_after)) commands.push("tool-state");
    throw new Error(`Required release validations failed: ${commands.join(", ")}`);
  }
}

export function computeReleasePayloadFingerprint(files) {
  if (!Array.isArray(files)) throw new Error("Release payload files must be an array.");
  const entries = files.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
        typeof entry.path !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256 || "") ||
        !Number.isInteger(entry.size_bytes) || entry.size_bytes < 0 ||
        typeof entry.classification !== "string" || typeof entry.integrity_mode !== "string") {
      throw new Error("Release payload contains a malformed inventory entry.");
    }
    normalizeRepositoryRelativePath(entry.path);
    return {
      path: entry.path,
      classification: entry.classification,
      integrity_mode: entry.integrity_mode,
      sha256: entry.sha256,
      size_bytes: entry.size_bytes
    };
  }).sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  if (new Set(entries.map(({ path: filePath }) => filePath)).size !== entries.length) {
    throw new Error("Release payload contains duplicate file paths.");
  }
  const hash = createHash("sha256");
  hash.update(`${RELEASE_PAYLOAD_FINGERPRINT_ALGORITHM}\n`, "utf8");
  updateFramed(hash, Buffer.from(JSON.stringify(entries), "utf8"));
  return hash.digest("hex");
}

export function createValidationEvidenceArtifact(run, { phase, payloadFingerprint }) {
  if (!runnerOwnedRuns.has(run) || runnerOwnedRuns.get(run) !== JSON.stringify(run)) {
    throw new Error("Evidence can only be created from a trusted runner execution.");
  }
  if (!["pre-commit", "post-commit"].includes(phase) ||
      !/^[a-f0-9]{64}$/.test(payloadFingerprint || "")) {
    throw new Error("Evidence phase or release payload fingerprint is invalid.");
  }
  const artifact = {
    format: POST_COMMIT_EVIDENCE_FORMAT,
    schema_version: POST_COMMIT_EVIDENCE_VERSION,
    phase,
    run_id: run.run_id,
    started_at: run.started_at,
    recorded_at: run.recorded_at,
    source_revision: run.source_state_before.source_revision,
    working_tree_fingerprint: run.source_state_before.working_tree_fingerprint,
    dependency_state_fingerprint: run.source_state_before.dependency_state_fingerprint,
    release_payload_fingerprint: payloadFingerprint,
    source_state_before: run.source_state_before,
    source_state_after: run.source_state_after,
    dependency_state: run.dependency_state,
    fingerprint_algorithm: RELEASE_FINGERPRINT_ALGORITHM,
    fingerprint_exclusions: RELEASE_FINGERPRINT_EXCLUSIONS,
    tool_state_before: run.tool_state_before,
    tool_state_after: run.tool_state_after,
    results: run.results
  };
  runnerOwnedArtifacts.set(artifact, JSON.stringify(artifact));
  return artifact;
}

function requireRecordedState(actual, expected, label) {
  if (!sameRecordedState(actual, expected)) throw new Error(`Evidence ${label} does not match the release candidate.`);
}

function decodeOutput(result, property) {
  const encoded = result[`${property}_base64`];
  if (typeof encoded !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    throw new Error(`Validation evidence has missing or malformed ${property} bytes: ${result.command}`);
  }
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded ||
      bytes.byteLength !== result[`${property}_bytes`] ||
      createHash("sha256").update(bytes).digest("hex") !== result[`${property}_sha256`]) {
    throw new Error(`Validation evidence ${property} bytes or hash do not match: ${result.command}`);
  }
  return bytes;
}

export function validateEvidenceArtifact(artifact, expected, now = new Date()) {
  if (!artifact || typeof artifact !== "object" || Array.isArray(artifact) ||
      artifact.format !== POST_COMMIT_EVIDENCE_FORMAT ||
      artifact.schema_version !== POST_COMMIT_EVIDENCE_VERSION ||
      artifact.phase !== "post-commit" ||
      !uuidPattern.test(artifact.run_id || "")) {
    throw new Error("Post-commit validation evidence has an unsupported or incomplete schema.");
  }
  const requiredState = {
    source_revision: expected.sourceRevision,
    working_tree_fingerprint: expected.fingerprint,
    dependency_state_fingerprint: expected.dependencyStateFingerprint
  };
  if (artifact.source_revision !== expected.sourceRevision ||
      artifact.working_tree_fingerprint !== expected.fingerprint ||
      artifact.dependency_state_fingerprint !== expected.dependencyStateFingerprint) {
    throw new Error("Post-commit evidence is bound to a different commit, source tree, or dependency state.");
  }
  if (artifact.release_payload_fingerprint !== expected.payloadFingerprint) {
    throw new Error("Post-commit evidence release payload fingerprint does not match.");
  }
  requireRecordedState(artifact.source_state_before, requiredState, "initial source state");
  requireRecordedState(artifact.source_state_after, requiredState, "final source state");
  if (artifact.fingerprint_algorithm !== RELEASE_FINGERPRINT_ALGORITHM ||
      JSON.stringify(artifact.fingerprint_exclusions) !== JSON.stringify(RELEASE_FINGERPRINT_EXCLUSIONS) ||
      !expected.dependencyState ||
      artifact.dependency_state?.fingerprint !== expected.dependencyStateFingerprint ||
      artifact.dependency_state?.package_lock_sha256 !== expected.dependencyState.package_lock_sha256 ||
      JSON.stringify(artifact.dependency_state?.packages) !== JSON.stringify(expected.dependencyState.packages) ||
      JSON.stringify(artifact.dependency_state?.workspace_links) !== JSON.stringify(expected.dependencyState.workspace_links)) {
    throw new Error("Post-commit evidence dependency or fingerprint details do not match.");
  }
  if (!expected.toolState ||
      JSON.stringify(artifact.tool_state_before) !== JSON.stringify(expected.toolState) ||
      JSON.stringify(artifact.tool_state_after) !== JSON.stringify(expected.toolState)) {
    throw new Error("Post-commit evidence toolchain does not match the current validation environment.");
  }
  const started = Date.parse(artifact.started_at);
  const recorded = Date.parse(artifact.recorded_at);
  if (!isoTimestampPattern.test(artifact.started_at || "") ||
      !isoTimestampPattern.test(artifact.recorded_at || "") ||
      !Number.isFinite(started) || !Number.isFinite(recorded) ||
      started > recorded || recorded > now.getTime() ||
      new Date(recorded).toISOString().slice(0, 10) !== now.toISOString().slice(0, 10)) {
    throw new Error("Post-commit evidence is stale or has invalid execution timestamps.");
  }
  if (!Array.isArray(artifact.results) ||
      artifact.results.length !== VALIDATION_COMMAND_SPECS.size ||
      artifact.results.some((result, index) =>
        result?.command !== [...VALIDATION_COMMAND_SPECS.keys()][index])) {
    throw new Error("Post-commit evidence is incomplete or has commands outside the fixed validation allowlist.");
  }

  for (const result of artifact.results) {
    const specification = VALIDATION_COMMAND_SPECS.get(result.command);
    const resultStarted = Date.parse(result.started_at);
    const resultCompleted = Date.parse(result.completed_at);
    if (!result || result.run_id !== artifact.run_id ||
        !uuidPattern.test(result.execution_id || "") ||
        result.executable !== specification.executable ||
        JSON.stringify(result.args) !== JSON.stringify(specification.args) ||
        result.cwd !== "repository-root" ||
        !Number.isInteger(result.exit_code) || result.exit_code < 0 ||
        !isoTimestampPattern.test(result.started_at || "") ||
        !isoTimestampPattern.test(result.completed_at || "") ||
        !Number.isFinite(resultStarted) || !Number.isFinite(resultCompleted) ||
        resultStarted < started || resultCompleted < resultStarted || resultCompleted > recorded ||
        !Number.isFinite(result.duration_ms) || result.duration_ms < 0) {
      throw new Error(`Malformed or incomplete validation command record: ${result?.command || "unknown"}`);
    }
    requireRecordedState(result.source_state_before, requiredState, `${result.command} starting state`);
    requireRecordedState(result.source_state_after, requiredState, `${result.command} ending state`);
    decodeOutput(result, "stdout");
    decodeOutput(result, "stderr");
    if (textTestCommands.has(result.command)) {
      const summary = parseTestSummary(
        `${Buffer.from(result.stdout_base64, "base64").toString("utf8")}\n` +
        Buffer.from(result.stderr_base64, "base64").toString("utf8")
      );
      if (!summary.counts || summary.counts.tests < 1 ||
          JSON.stringify(summary.counts) !== JSON.stringify({
            tests: result.tests,
            passed: result.passed,
            failed: result.failed,
            skipped: result.skipped,
            cancelled: result.cancelled,
            todo: result.todo
          })) {
        throw new Error(`Validation output and test totals do not match: ${result.command}`);
      }
    }
    if (expectedResultStatus(result) !== result.status) {
      throw new Error(`Validation result status does not match captured output and exit code: ${result.command}`);
    }
  }
  return artifact.results;
}

export async function assertCleanWorkingTree(root = repositoryRoot) {
  const status = execFileSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  }).trim();
  if (status) throw new Error("Post-commit validation requires a clean working tree.");
}

async function assertEvidencePathOutsideRepository(root, evidencePath) {
  if (!path.isAbsolute(evidencePath)) throw new Error("Evidence output path must be absolute.");
  if (process.platform === "win32" && /^\\\\/.test(evidencePath)) {
    throw new Error("Evidence output must use a local filesystem path, not a UNC or device path.");
  }
  const repository = await realpath(root);
  const parent = await realpath(path.dirname(evidencePath));
  const relativeParent = path.relative(repository, parent);
  if (!relativeParent || (relativeParent !== ".." &&
      !relativeParent.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeParent))) {
    throw new Error("Validation evidence must be stored outside the release repository.");
  }
  const resolvedPath = path.join(parent, path.basename(evidencePath));
  return resolvedPath;
}

export async function writeValidationEvidenceArtifact(root, evidencePath, artifact) {
  if (!artifact || runnerOwnedArtifacts.get(artifact) !== JSON.stringify(artifact)) {
    throw new Error("Only an unchanged artifact from the trusted validation runner can be written.");
  }
  const resolvedPath = await assertEvidencePathOutsideRepository(root, evidencePath);
  await writeFile(resolvedPath, `${JSON.stringify(artifact, null, 2)}\n`, {
    encoding: "utf8",
    flag: "wx"
  });
  return resolvedPath;
}

export async function verifyPostCommitEvidenceArtifact(root, evidencePath) {
  await assertCleanWorkingTree(root);
  const artifactPath = await assertEvidencePathOutsideRepository(root, evidencePath);
  const fileInfo = await lstat(artifactPath);
  if (!fileInfo.isFile() || fileInfo.isSymbolicLink()) {
    throw new Error("Validation evidence artifact must be a regular file.");
  }
  const artifact = JSON.parse(await readFile(artifactPath, "utf8"));
  const integrityManifest = JSON.parse(await readFile(path.join(root, INTEGRITY_MANIFEST_PATH), "utf8"));
  const currentState = await getCurrentSourceState(root);
  const currentTools = await getCurrentToolState(root, currentState.dependencyState);
  const payloadFingerprint = computeReleasePayloadFingerprint(integrityManifest.files);
  validateEvidenceArtifact(artifact, {
    sourceRevision: currentState.sourceRevision,
    fingerprint: currentState.fingerprint,
    dependencyStateFingerprint: currentState.dependencyStateFingerprint,
    dependencyState: currentState.dependencyState,
    payloadFingerprint,
    toolState: currentTools
  });
  const verificationRun = await executeValidationRun(root);
  assertValidationPassed(verificationRun);
  if (JSON.stringify(verificationRun.tool_state_before) !== JSON.stringify(currentTools) ||
      JSON.stringify(verificationRun.tool_state_after) !== JSON.stringify(currentTools)) {
    throw new Error("Toolchain changed while post-commit evidence was being verified.");
  }
  const freshResults = new Map(verificationRun.results.map((result) => [result.command, result]));
  for (const result of artifact.results) {
    const fresh = freshResults.get(result.command);
    if (!fresh || fresh.status !== result.status || fresh.exit_code !== result.exit_code ||
        (textTestCommands.has(result.command) &&
          JSON.stringify({
            tests: fresh.tests, passed: fresh.passed, failed: fresh.failed,
            skipped: fresh.skipped, cancelled: fresh.cancelled, todo: fresh.todo
          }) !== JSON.stringify({
            tests: result.tests, passed: result.passed, failed: result.failed,
            skipped: result.skipped, cancelled: result.cancelled, todo: result.todo
          }))) {
      throw new Error(`Current validation does not reproduce the evidence result: ${result.command}`);
    }
  }
  await assertCleanWorkingTree(root);
  const finalState = await getCurrentSourceState(root);
  const finalManifest = JSON.parse(await readFile(path.join(root, INTEGRITY_MANIFEST_PATH), "utf8"));
  const finalPayloadFingerprint = computeReleasePayloadFingerprint(finalManifest.files);
  if (finalState.sourceRevision !== currentState.sourceRevision ||
      finalState.fingerprint !== currentState.fingerprint ||
      finalState.dependencyStateFingerprint !== currentState.dependencyStateFingerprint ||
      finalPayloadFingerprint !== payloadFingerprint) {
    throw new Error("Release candidate changed during post-commit evidence verification.");
  }
  return { artifact, verificationRun };
}

export function validateDistributionCompleteness(
  discoveredEntries,
  manifestEntries,
  { distributableClassifications, allowedMissingPaths = [] }
) {
  const distributable = new Set(distributableClassifications);
  const allowedMissing = new Set(allowedMissingPaths);
  const discovered = new Map();
  const manifest = new Map();

  for (const entry of discoveredEntries) {
    normalizeRepositoryRelativePath(entry.path);
    if (discovered.has(entry.path)) {
      throw new Error(`Duplicate or overlapping discovered classification: ${entry.path}`);
    }
    discovered.set(entry.path, entry.classification);
  }
  for (const entry of manifestEntries) {
    normalizeRepositoryRelativePath(entry.path);
    if (manifest.has(entry.path)) {
      const prior = manifest.get(entry.path);
      const message = prior === entry.classification ? "Duplicate" : "Overlapping";
      throw new Error(`${message} manifest classification: ${entry.path}`);
    }
    manifest.set(entry.path, entry.classification);
  }

  for (const [file, classification] of discovered) {
    if (!manifest.has(file)) throw new Error(`Omitted candidate file: ${file}`);
    if (manifest.get(file) !== classification) {
      throw new Error(`Manifest classification does not match discovered file: ${file}`);
    }
  }
  for (const [file, classification] of manifest) {
    if (discovered.has(file)) continue;
    if (!allowedMissing.has(file) || distributable.has(classification)) {
      throw new Error(`Unexpected manifest entry: ${file}`);
    }
  }
}
