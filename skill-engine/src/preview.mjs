import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import {
  computeSkillContentHash,
  canonicalTextBytes,
  listSkillContentFiles,
  repositoryRoot,
  resolveSkillDirectory,
  resolveWithinRoot,
  validateSkillDirectory
} from "./skill-package.mjs";

export const SAMPLE_SKILL_PATH = "skill-engine/test/fixtures/sample-skill";

async function hashFileSet(files) {
  const hash = createHash("sha256");
  const sorted = [...files].sort((left, right) =>
    left.path < right.path ? -1 : left.path > right.path ? 1 : 0
  );
  for (const file of sorted) {
    const name = Buffer.from(file.path, "utf8");
    const content = canonicalTextBytes(await readFile(file.absolutePath));
    hash.update(String(name.byteLength));
    hash.update(":");
    hash.update(name);
    hash.update(String(content.byteLength));
    hash.update(":");
    hash.update(content);
  }
  return hash.digest("hex");
}

async function inspectExistingTarget(root, relativePath) {
  const absolutePath = resolveWithinRoot(root, relativePath);
  const parts = path.relative(path.resolve(root), absolutePath).split(path.sep);
  let current = path.resolve(root);
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    let info;
    try {
      info = await lstat(current);
    } catch (error) {
      if (error.code === "ENOENT") return { status: "absent", action: "none-preview-only" };
      throw error;
    }
    if (info.isSymbolicLink()) return { status: "unsafe-symlink", action: "preserve-and-require-review" };
    if (index < parts.length - 1 && !info.isDirectory()) {
      return { status: "blocked-by-non-directory", action: "preserve-and-require-review" };
    }
  }
  return { status: "present-unmanaged", action: "preserve-and-require-review" };
}

export async function createPackagingPreview(root = repositoryRoot) {
  const sourceDirectory = await resolveSkillDirectory(root, SAMPLE_SKILL_PATH);
  const validation = await validateSkillDirectory(sourceDirectory);
  if (!validation.valid) {
    throw new Error(`The preview fixture is invalid: ${validation.errors.map((error) => error.message).join("; ")}`);
  }

  const metadata = validation.metadata;
  if (metadata.id !== "sample-skill" ||
      metadata.approval.status !== "proposed" ||
      metadata.lifecycleStatus !== "proposed") {
    throw new Error("Packaging preview accepts only the unapproved test-fixture sample.");
  }

  const sourceFiles = await listSkillContentFiles(sourceDirectory);
  const sourceHash = await computeSkillContentHash(sourceDirectory);
  const files = sourceFiles.map((file) => ({
    path: file.relativePath,
    absolutePath: file.absolutePath
  }));
  const predictedTargetHash = await hashFileSet(files);
  const listedFiles = files.map(({ path: filePath }) => filePath).sort();

  const codexMetadata = [
    "interface:",
    "  display_name: \"Read-only preview sample\"",
    "  short_description: \"A harmless checklist packaging fixture\"",
    "  default_prompt: \"Use the read-only preview sample checklist.\"",
    "policy:",
    "  allow_implicit_invocation: false"
  ].join("\n");
  const copilotTarget = `.github/skills/${metadata.id}`;
  const codexTarget = `.agents/skills/${metadata.id}`;

  return {
    mode: "preview-only",
    installsFiles: false,
    source: SAMPLE_SKILL_PATH,
    skillId: metadata.id,
    version: metadata.version,
    approvalStatus: metadata.approval.status,
    sourceContentHash: sourceHash,
    contentHashAlgorithm: "sha256:length-framed-posix-relative-path-and-file-bytes",
    canonicalFiles: listedFiles,
    targets: [
      {
        host: "copilot",
        path: copilotTarget,
        existingTarget: await inspectExistingTarget(root, copilotTarget),
        files: listedFiles,
        requiredHostMetadata: [],
        optionalHostMetadata: [],
        transformation: "none",
        predictedContentHash: predictedTargetHash,
        hashMatchesCanonical: predictedTargetHash === sourceHash,
        limitations: [
          "This preview does not verify actual Copilot discovery.",
          "The fixture is proposed and is not approved for Copilot."
        ]
      },
      {
        host: "codex",
        path: codexTarget,
        existingTarget: await inspectExistingTarget(root, codexTarget),
        files: listedFiles,
        requiredHostMetadata: [],
        optionalHostMetadata: [
          {
            path: "agents/openai.yaml",
            format: "Codex skill UI/policy metadata",
            content: codexMetadata
          }
        ],
        transformation: "none",
        predictedContentHash: predictedTargetHash,
        hashMatchesCanonical: predictedTargetHash === sourceHash,
        limitations: [
          "Codex metadata is optional and is not needed to discover this standard skill.",
          "This preview does not verify actual Codex discovery.",
          "The fixture is proposed and is not approved for Codex."
        ]
      }
    ],
    note: "The source files and target directories were only read or described; no installation or filesystem write occurred."
  };
}
