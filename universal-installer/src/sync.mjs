import { copyFile, lstat, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const ALLOWED_ROOTS = [
  "00-core", "01-universal-skills", "02-specialized-skills",
  "03-technology-adapters", "04-agent-adapters", "08-governance",
  "09-shared-knowledge", "10-workflows", "11-templates",
  ".agents/skills"
];
const EXCLUDED_NAMES = new Set([".git", ".knowledge-updater", "node_modules", "12-archive", "dist", "build"]);
const SENSITIVE = /(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:api[_-]?key|secret|password|access[_-]?token)\s*[:=]\s*[^\s]{8,}|\b(?:sk|ghp|github_pat)_[A-Za-z0-9_]{20,}|(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql):\/\/[^\s]+:[^\s]+@)/i;
const PERSONAL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

function normalize(relativePath) {
  return relativePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

export function validateSyncCandidate(relativePath, content) {
  const normalized = normalize(relativePath);
  if (!normalized.endsWith(".md")) return { eligible: false, reason: "Only Markdown knowledge is synchronizable." };
  if (!ALLOWED_ROOTS.some((root) => normalized === root || normalized.startsWith(`${root}/`))) {
    return { eligible: false, reason: "Path is outside canonical reusable-knowledge folders." };
  }
  if (normalized.split("/").some((part) => EXCLUDED_NAMES.has(part) || part === "..")) {
    return { eligible: false, reason: "Excluded or traversal path." };
  }
  if (SENSITIVE.test(content) || PERSONAL.test(content)) {
    return { eligible: false, reason: "Secret or personal-data pattern detected." };
  }
  return { eligible: true, reason: "Eligible reusable knowledge candidate." };
}

export async function planSync(sourceRoot, targetRepository, candidatePaths) {
  const source = path.resolve(sourceRoot);
  const target = path.resolve(targetRepository);
  const actions = [];
  for (const candidate of candidatePaths.map(normalize)) {
    if (candidate.includes("..")) {
      actions.push({ path: candidate, status: "REJECTED", reason: "Traversal is not allowed." });
      continue;
    }
    const sourcePath = path.join(source, ...candidate.split("/"));
    let content;
    try { content = await readFile(sourcePath, "utf8"); }
    catch (error) { actions.push({ path: candidate, status: "REJECTED", reason: "Candidate could not be read." }); continue; }
    const validation = validateSyncCandidate(candidate, content);
    if (!validation.eligible) {
      actions.push({ path: candidate, status: "REJECTED", reason: validation.reason });
      continue;
    }
    let destinationState = "CREATE";
    try {
      const current = await readFile(path.join(target, ...candidate.split("/")), "utf8");
      destinationState = current === content ? "UNCHANGED" : "UPDATE";
    } catch {}
    actions.push({ path: candidate, status: "READY", destinationState, reason: validation.reason });
  }
  return { source, target, actions, publishable: actions.some((item) => item.status === "READY" && item.destinationState !== "UNCHANGED") };
}

export function runGit(repository, args) {
  return new Promise((resolve, reject) => {
    const child = spawn("git", ["-C", repository, ...args], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout.trim()) : reject(new Error(`Git ${args[0] || ""} failed: ${stderr.trim()}`)));
  });
}

export async function applySync(sourceRoot, targetRepository, candidatePaths, { authorize = false, createCommit = false } = {}) {
  if (!authorize) throw new Error("Owner authorization is required.");
  const plan = await planSync(sourceRoot, targetRepository, candidatePaths);
  if (!plan.publishable) return { status: "NOTHING_TO_SYNC", plan };
  for (const action of plan.actions) {
    if (action.status !== "READY" || action.destinationState === "UNCHANGED") continue;
    const sourcePath = path.join(plan.source, ...action.path.split("/"));
    const destinationPath = path.join(plan.target, ...action.path.split("/"));
    await mkdir(path.dirname(destinationPath), { recursive: true });
    await copyFile(sourcePath, destinationPath);
  }
  let commit;
  if (createCommit) {
    await runGit(plan.target, ["add", "--", ...plan.actions.filter((item) => item.status === "READY" && item.destinationState !== "UNCHANGED").map((item) => item.path)]);
    await runGit(plan.target, ["diff", "--cached", "--quiet"]).catch(() => {});
    const status = await runGit(plan.target, ["status", "--porcelain"]);
    if (status) {
      await runGit(plan.target, ["commit", "-m", "Sync verified reusable AI-SKILLS knowledge"]);
      commit = await runGit(plan.target, ["rev-parse", "HEAD"]);
    }
  }
  return { status: "APPLIED", plan, commit: commit || null };
}

export async function rollbackSync(targetRepository, commit) {
  if (!/^[0-9a-f]{7,64}$/i.test(commit || "")) throw new Error("A valid commit SHA is required.");
  await runGit(targetRepository, ["revert", "--no-edit", commit]);
  return { status: "ROLLED_BACK", targetRepository: path.resolve(targetRepository), revertedCommit: commit };
}

export async function pushSync(targetRepository, { authorize = false, remote = "origin", branch = "main" } = {}) {
  if (!authorize) throw new Error("Owner authorization is required.");
  await runGit(targetRepository, ["push", remote, `HEAD:${branch}`]);
  const head = await runGit(targetRepository, ["rev-parse", "HEAD"]);
  return { status: "PUSHED", targetRepository: path.resolve(targetRepository), remote, branch, head };
}

export async function verifySync(targetRepository, expectedCommit) {
  if (!/^[0-9a-f]{7,64}$/i.test(expectedCommit || "")) throw new Error("A valid commit SHA is required.");
  const head = await runGit(targetRepository, ["rev-parse", "HEAD"]);
  const status = await runGit(targetRepository, ["status", "--porcelain"]);
  return {
    status: head.startsWith(expectedCommit) ? "VERIFIED" : "COMMIT_MISMATCH",
    head,
    workingTreeClean: status.length === 0,
    expectedCommit
  };
}
