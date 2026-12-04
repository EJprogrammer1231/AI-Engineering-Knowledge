#!/usr/bin/env node
import { constants } from "node:fs";
import { lstat, open } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { applyBootstrap } from "./apply-bootstrap.mjs";
import { initGitTarget } from "./init-git.mjs";
import { planBootstrap } from "./plan-bootstrap.mjs";
import { validateProject } from "./validate-project.mjs";

const REVIEW_FORMAT = "ai-skills-project-bootstrap-review";
const REVIEW_VERSION = 1;
const MAX_REVIEW_BYTES = 1024 * 1024;
const SUPPORTED_TYPES = new Set(["javascript", "typescript", "react-vite", "node-express", "mern", "generic"]);
const USAGE = `Usage:
  node src/cli.mjs plan --target <absolute-local-path> [--format human|json]
  node src/cli.mjs apply --target <absolute-local-path> --plan-file <review.json> --confirm [--generic | --resolve <type> --confirm-resolution]
  node src/cli.mjs validate --target <absolute-local-path> [--format human|json]
  node src/cli.mjs init-git --target <absolute-local-path> --confirm [--format human|json]`;

const COMMAND_OPTIONS = Object.freeze({
  plan: { values: new Set(["--target", "--format"]), flags: new Set() },
  apply: { values: new Set(["--target", "--plan-file", "--format", "--resolve"]), flags: new Set(["--confirm", "--generic", "--confirm-resolution"]) },
  validate: { values: new Set(["--target", "--format"]), flags: new Set() },
  "init-git": { values: new Set(["--target", "--format"]), flags: new Set(["--confirm"]) }
});

class CliInputError extends Error {}

function parseArguments(argv) {
  if (argv.length === 1 && argv[0] === "--help") return { help: true };
  const [command, ...tokens] = argv;
  const schema = COMMAND_OPTIONS[command];
  if (!schema) throw new CliInputError("A supported command is required.");
  const options = {};
  const seen = new Set();
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith("--")) throw new CliInputError("Unexpected positional argument.");
    const equalAt = token.indexOf("=");
    const name = equalAt < 0 ? token : token.slice(0, equalAt);
    if (!schema.values.has(name) && !schema.flags.has(name)) throw new CliInputError("Unknown option.");
    if (seen.has(name)) throw new CliInputError("Duplicate option.");
    seen.add(name);
    if (schema.flags.has(name)) {
      if (equalAt >= 0) throw new CliInputError("Boolean options do not take values.");
      options[name.slice(2)] = true;
      continue;
    }
    let value;
    if (equalAt >= 0) value = token.slice(equalAt + 1);
    else value = tokens[++index];
    if (typeof value !== "string" || value === "" || value.startsWith("--")) throw new CliInputError("Option value is missing or malformed.");
    options[name.slice(2)] = value;
  }
  if (!options.target) throw new CliInputError("--target is required.");
  const targetPath = normalizeTargetPath(options.target);
  const format = options.format ?? "human";
  if (format !== "human" && format !== "json") throw new CliInputError("--format must be human or json.");
  if (command === "apply") {
    if (!options["plan-file"]) throw new CliInputError("--plan-file is required for apply.");
    if (options.resolve && !SUPPORTED_TYPES.has(options.resolve)) throw new CliInputError("--resolve must name a supported type or generic.");
    if (options["confirm-resolution"] && !options.resolve) throw new CliInputError("--confirm-resolution requires --resolve.");
    if (options.generic && options.resolve) throw new CliInputError("--generic and --resolve cannot be combined.");
  }
  return { command, options, targetPath, format };
}

function normalizeTargetPath(value) {
  if (/^(?:\\\\|\/\/)/.test(value)) throw new CliInputError("UNC target paths are not allowed.");
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(value)) throw new CliInputError("Parent-traversal target paths are not allowed.");
  if (path.sep === "\\" && /^[A-Za-z]:(?![\\/])/.test(value)) throw new CliInputError("Drive-relative target paths are not allowed.");
  if (!path.isAbsolute(value)) throw new CliInputError("An absolute local --target path is required.");
  return path.resolve(value);
}

function sanitizeEvidence(evidence = []) {
  const output = new Set();
  for (const item of evidence) {
    if (typeof item !== "string") continue;
    const dependency = item.match(/^(dependencies|devDependencies|peerDependencies|optionalDependencies) dependency: (react|vite|express|mongodb|mongoose|typescript)$/);
    if (dependency) output.add(`${dependency[1]} dependency: ${dependency[2]}`);
    else if (item.startsWith("TypeScript source file:")) output.add("TypeScript source file present");
    else if (item.startsWith("JavaScript source file:")) output.add("JavaScript source file present");
    else if (item === "package.json declares type: module") output.add(item);
    else if (item.startsWith("Vite configuration file:")) output.add("Vite configuration file present");
    else if (item.startsWith("backend entry point:")) output.add("Backend entry point present");
    else if (item.startsWith("backend configuration file:")) output.add("Backend configuration file present");
    else if (item.includes("matched Vite executable")) output.add("Vite script evidence present (command text redacted)");
    else if (item.includes("matched backend entry command")) output.add("Backend entry script evidence present (command text redacted)");
    else if (item.includes("TypeScript executable")) output.add("TypeScript script evidence present (command text redacted)");
  }
  return [...output].sort();
}

function sanitizeDetectionWarnings(warnings = []) {
  const output = new Set();
  for (const warning of warnings) {
    if (typeof warning !== "string") continue;
    if (warning.includes("malformed JSON")) output.add("package.json is malformed; parser details omitted.");
    else if (warning.includes("parent traversal")) output.add("Project path contains a rejected traversal component.");
    else if (warning.includes("UNC") || warning.includes("Network/UNC")) output.add("Network-style project paths are not allowed.");
    else if (warning.toLowerCase().includes("symlink")) output.add("A symlinked project path was rejected or skipped.");
    else if (warning.toLowerCase().includes("access restriction")) output.add("Some project paths could not be accessed.");
    else if (warning.startsWith("Source scan")) output.add("The bounded source scan skipped or capped some entries.");
    else if (warning.includes("package.json")) output.add("package.json is missing, changed, malformed, or contains incomplete metadata.");
    else if (warning.includes("React") || warning.includes("Express") || warning.includes("MongoDB") || warning.includes("Vite") || warning.includes("TypeScript")) {
      output.add("Technology evidence is incomplete or conflicting; inspect the evidence summary before applying.");
    } else output.add("Project detection reported an uncertainty; details omitted.");
  }
  return [...output].sort();
}

function safeReview(plan) {
  return {
    targetPath: plan.targetPath,
    resolvedTargetPath: plan.resolvedTargetPath,
    projectName: plan.projectName,
    detection: {
      projectType: plan.detection.projectType,
      confidence: plan.detection.confidence,
      confidenceReason: plan.detection.confidenceReason,
      evidence: sanitizeEvidence(plan.detection.evidence),
      warnings: sanitizeDetectionWarnings(plan.detection.warnings)
    },
    git: {
      status: plan.git.status,
      root: plan.git.root,
      markerType: plan.git.markerType ?? null,
      enclosingRoots: [...(plan.git.enclosingRoots ?? [])]
    },
    plannedFiles: plan.plannedFiles.map(({ path: filePath, action, reason }) => ({ path: filePath, action, reason })),
    warnings: sanitizeDetectionWarnings(plan.warnings),
    blockingErrors: [...plan.blockingErrors],
    status: plan.status
  };
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function makeArtifact(plan) {
  return {
    format: REVIEW_FORMAT,
    version: REVIEW_VERSION,
    targetPath: plan.resolvedTargetPath,
    review: safeReview(plan)
  };
}

function validateArtifactShape(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).sort().join(",") === "format,review,targetPath,version"
    && value.format === REVIEW_FORMAT
    && value.version === REVIEW_VERSION
    && typeof value.targetPath === "string"
    && value.review && typeof value.review === "object" && !Array.isArray(value.review);
}

async function readReviewArtifact(filePath) {
  const resolved = path.resolve(filePath);
  let before;
  try {
    before = await lstat(resolved, { bigint: true });
  } catch {
    throw new CliInputError("Review artifact could not be read.");
  }
  if (before.isSymbolicLink() || !before.isFile() || before.size > BigInt(MAX_REVIEW_BYTES)) {
    throw new CliInputError("Review artifact must be a regular file no larger than 1 MiB.");
  }
  let handle;
  try {
    handle = await open(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile() || opened.size > BigInt(MAX_REVIEW_BYTES)) throw new CliInputError("Review artifact is invalid or too large.");
    let content = await handle.readFile({ encoding: "utf8" });
    if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
    let parsed;
    try { parsed = JSON.parse(content); }
    catch { throw new CliInputError("Review artifact is not valid JSON."); }
    if (!validateArtifactShape(parsed)) throw new CliInputError("Review artifact format or version is unsupported.");
    return parsed;
  } catch (error) {
    if (error instanceof CliInputError) throw error;
    throw new CliInputError("Review artifact could not be safely read.");
  } finally {
    await handle?.close().catch(() => {});
  }
}

function safeApplyResult(result) {
  return {
    status: result.status,
    targetPath: result.plan?.resolvedTargetPath ?? result.targetPath,
    projectType: result.projectType,
    resolution: result.resolution,
    outputs: result.outputs,
    warnings: sanitizeDetectionWarnings(result.warnings),
    blockingErrors: result.blockingErrors.map((item) => String(item).replace(/package\.json[^\n]*/gi, "package.json details omitted"))
  };
}

function humanPlan(artifact) {
  const review = artifact.review;
  return [
    `Target: ${artifact.targetPath}`,
    `Project type: ${review.detection.projectType} (${review.detection.confidence})`,
    `Reason: ${review.detection.confidenceReason}`,
    `Evidence:`,
    ...(review.detection.evidence.length ? review.detection.evidence.map((item) => `  - ${item}`) : ["  - none"]),
    `Git boundary: ${review.git.status}${review.git.root ? ` at ${review.git.root}` : ""}`,
    `Planned files:`,
    ...review.plannedFiles.map((item) => `  - ${item.path}: ${item.action} (${item.reason})`),
    ...(review.warnings.length ? ["Warnings:", ...review.warnings.map((item) => `  - ${item}`)] : []),
    ...(review.blockingErrors.length ? ["Blockers:", ...review.blockingErrors.map((item) => `  - ${item}`)] : []),
    `Plan status: ${review.status}`
  ].join("\n");
}

function emit(value, format, io, renderHuman = (item) => JSON.stringify(item, null, 2)) {
  if (format === "json") io.stdout(`${JSON.stringify(value)}\n`);
  else io.stdout(`${renderHuman(value)}\n`);
}

async function execute(parsed, io) {
  const { command, options, targetPath, format } = parsed;
  if (command === "plan") {
    const plan = await planBootstrap(targetPath);
    const artifact = makeArtifact(plan);
    emit(artifact, format, io, humanPlan);
    return plan.status === "BLOCKED" ? 2 : 0;
  }
  if (command === "apply") {
    if (!options.confirm) throw new CliInputError("--confirm is required for apply.");
    const artifact = await readReviewArtifact(options["plan-file"]);
    if (artifact.targetPath !== targetPath || artifact.review.targetPath !== targetPath || artifact.review.resolvedTargetPath !== targetPath) {
      throw new CliInputError("Review artifact target does not match --target.");
    }
    const freshPlan = await planBootstrap(targetPath);
    if (stableStringify(safeReview(freshPlan)) !== stableStringify(artifact.review)) {
      throw new CliInputError("Target state differs from the reviewed plan; generate and review a new plan.");
    }
    if (freshPlan.detection.projectType === "unknown" && !options.generic) {
      throw new CliInputError("Unknown detection requires explicit --generic selection.");
    }
    if (freshPlan.detection.projectType === "ambiguous" && (!options.resolve || !options["confirm-resolution"])) {
      throw new CliInputError("Ambiguous detection requires --resolve <type> and --confirm-resolution.");
    }
    if (freshPlan.detection.projectType !== "ambiguous" && (options.resolve || options["confirm-resolution"])) {
      throw new CliInputError("--resolve options are allowed only for ambiguous detection.");
    }
    const result = await applyBootstrap({
      targetPath,
      reviewedPlan: freshPlan,
      confirmation: true,
      genericMode: options.generic === true,
      resolutionConfirmed: options["confirm-resolution"] === true,
      resolvedProjectType: options.resolve ?? null
    });
    const safe = safeApplyResult(result);
    emit(safe, format, io, (item) => [
      `Apply status: ${item.status}`,
      `Target: ${item.targetPath}`,
      `Project type: ${item.projectType}${item.resolution ? ` (${item.resolution})` : ""}`,
      ...item.outputs.map((output) => `  - ${output.path}: ${output.status} (${output.message})`),
      ...item.warnings.map((warning) => `Warning: ${warning}`),
      ...item.blockingErrors.map((error) => `Blocked: ${error}`)
    ].join("\n"));
    if (result.status === "PARTIAL") return 4;
    if (result.status === "BLOCKED") return 2;
    if (result.status === "FAILED") return 3;
    return 0;
  }
  if (command === "validate") {
    const result = await validateProject(targetPath);
    emit(result, format, io, (item) => [
      `Validation: ${item.status}`,
      `Target: ${item.targetPath}`,
      ...(item.projectType ? [`Detected type: ${item.projectType}`] : []),
      ...item.files.map((file) => `  - ${file.path}: ${file.status} (${file.message})`),
      ...item.errors.map((error) => `Error: ${error}`),
      ...item.warnings.map((warning) => `Warning: ${warning}`),
      ...item.unsupportedChecks.map((check) => `Unsupported: ${check}`)
    ].join("\n"));
    return result.errors.length ? 1 : 0;
  }
  if (command === "init-git") {
    if (!options.confirm) throw new CliInputError("--confirm is required for init-git.");
    const result = await initGitTarget(targetPath, { confirmation: true });
    emit(result, format, io, (item) => [
      `Git initialization: ${item.status}`,
      `Target: ${item.targetPath}`,
      ...item.errors.map((error) => `Error: ${error}`),
      ...(item.message ? [item.message] : [])
    ].join("\n"));
    return result.status === "SUCCEEDED" ? 0 : result.status === "BLOCKED" ? 2 : 3;
  }
  throw new CliInputError("A supported command is required.");
}

export async function runCli(argv = process.argv.slice(2), io = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text)
}) {
  const wantsJson = argv.some((item, index) => item === "--format" && argv[index + 1] === "json" || item === "--format=json");
  try {
    const parsed = parseArguments(argv);
    if (parsed.help) {
      io.stdout(`${USAGE}\n`);
      return 0;
    }
    return await execute(parsed, io);
  } catch (error) {
    const message = error instanceof CliInputError ? error.message : "Unexpected CLI failure; no sensitive details were printed.";
    if (wantsJson) io.stdout(`${JSON.stringify({ error: message })}\n`);
    else io.stderr(`${message}\n${error instanceof CliInputError ? USAGE : ""}${error instanceof CliInputError ? "\n" : ""}`);
    return error instanceof CliInputError ? 2 : 3;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await runCli();
}
