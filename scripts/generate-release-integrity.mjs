import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  approvalRecordMembers,
  assertValidApprovalRecordCoverage,
  expectedApprovedSkillsFromManifest
} from "../skill-engine/src/approval-record.mjs";
import { assertApprovedSkillBaseline } from "../skill-engine/src/approved-skill-baseline.mjs";
import { inspectRepositoryPath, normalizeRepositoryRelativePath } from "../skill-engine/src/repository-path.mjs";
import {
  discoverTrackedRegularFiles,
  DISTRIBUTION_MANIFEST_PATH,
  INTEGRITY_MANIFEST_PATH,
  validateDistributionCompleteness,
  verifyPostCommitEvidenceArtifact
} from "../skill-engine/src/release-evidence.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distributionPath = DISTRIBUTION_MANIFEST_PATH;
const integrityPath = INTEGRITY_MANIFEST_PATH;
const releaseEvidencePrefix = "12-archive/release-evidence/";
const expectedReleaseEvidenceCount = 59;
const textExtensions = new Set([".md", ".json", ".mjs", ".yml"]);
const textFileNames = new Set([".gitignore", "LICENSE"]);
const distributable = new Set([
  "REQUIRED_PUBLIC_DISTRIBUTION",
  "OPTIONAL_PUBLIC_DOCUMENTATION",
  "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS"
]);
const classes = new Set([
  ...distributable,
  "EXCLUDE_PRIVATE_OR_RUNTIME",
  "EXCLUDE_SECRET_OR_SENSITIVE",
  "EXCLUDE_MOPA",
  "EXCLUDE_UNRELATED_OR_UNAPPROVED",
  "NEEDS_OWNER_REVIEW"
]);
const unselectedWorktreeRoots = ["docs/architecture/", "research/", "stage1d-planning/"];
const ignoredDirectoryNames = new Set([
  ".git",
  "node_modules",
  ".knowledge-updater",
  ".ai-skills-brain"
]);
const updates = new Map([
  [".mcp.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Workspace MCP configuration exposes read-only tools; write operations are disabled by default in the server."]],
  ["README.md", ["REQUIRED_PUBLIC_DISTRIBUTION", "Root developer documentation explains the product, setup, packages, Agent Skills, and support boundaries."]],
  ["docs/PROVENANCE.md", ["REQUIRED_PUBLIC_DISTRIBUTION", "Records repository ownership statements, source review limitations, and current approved host scope."]],
  ["MANIFEST.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Release metadata declares all workspaces, prerequisites, and the file-level distribution manifest."]],
  ["RELEASE-INTEGRITY-MANIFEST.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Generated integrity inventory for the exact required and optional public distribution files."]],
  ["06-audit/AI-SKILLS-AUDIT-20261205-080004.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["06-audit/AI-SKILLS-BENCHMARK-RECOVERY-AND-BASELINE-20261205-2314.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["06-audit/AI-SKILLS-RELIABILITY-AUDIT-20261205-081500.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["06-audit/AI-SKILLS-RELIABILITY-INTEGRATION-VALIDATION-20261205-082000.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["AGENT-INTEGRATION-SPEC.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["CODEX-MCP-INTEGRATION-TEST.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["COPILOT-KNOWLEDGE-DELIVERY-VALIDATION.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["COPILOT-MCP-CONNECTION-REPAIR-REPORT.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["FINAL-DOCUMENTATION-RESTRUCTURING-IMPLEMENTATION-REPORT.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains historical implementation and workstation-specific context; retained locally, excluded from public distribution."]],
  ["OLLAMA-COMPATIBILITY-REPORT.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["OLLAMA-SETUP-GUIDE.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["OLLAMA-TEST-REPORT.md", ["EXCLUDE_PRIVATE_OR_RUNTIME", "Contains local workstation, local service, external project, or session-state path details; retained locally, excluded from public distribution."]],
  ["skill-library/skills/read-only-change-review/SKILL.md", ["EXCLUDE_UNRELATED_OR_UNAPPROVED", "Owner-directed exclusion of a proposed, unapproved engine sample; retain source and validation evidence internally, with no public or host-discoverable package."]],
  ["skill-library/skills/read-only-change-review/skill.json", ["EXCLUDE_UNRELATED_OR_UNAPPROVED", "Owner-directed exclusion of a proposed, unapproved engine sample; retain source and validation evidence internally, with no public or host-discoverable package."]],
  ["skill-library/skills/verified-engineering-workflow/SKILL.md", ["EXCLUDE_UNRELATED_OR_UNAPPROVED", "Proposed source implementation retained internally; publication is represented only by the approved canonical and Copilot host-discovery copies."]],
  ["skill-library/skills/verified-engineering-workflow/skill.json", ["EXCLUDE_UNRELATED_OR_UNAPPROVED", "Unapproved proposal metadata retained internally; publication is represented only by the approved canonical host-discovery package."]],
  ["M16-CLEAN-CLONE-VALIDATION.md", ["NEEDS_OWNER_REVIEW", "Historical M16 clean-clone evidence is superseded by M17 and retained internally; not selected as current public engineering documentation."]],
  ["M16-DEPENDENCY-AND-INSTALLATION-AUDIT.md", ["NEEDS_OWNER_REVIEW", "Contains temporary observed host versions and superseded four-workspace installation evidence; retain internally, exclude from public payload."]],
  ["M16-DEVELOPER-ONBOARDING.md", ["NEEDS_OWNER_REVIEW", "Contains machine-specific host and local model observations and is superseded by the M17 README review; retain internally."]],
  ["M16-DISTRIBUTION-INVENTORY.md", ["NEEDS_OWNER_REVIEW", "Superseded M16 file counts and candidate inventory; retain as internal audit evidence, not current public documentation."]],
  ["M16-END-TO-END-REPORT.md", ["NEEDS_OWNER_REVIEW", "Historical M16 test and clean-clone evidence is superseded by M17; retain internally, exclude from public payload."]],
  ["M16-M10-INTEGRITY-BLOCKER-INVESTIGATION.md", ["NEEDS_OWNER_REVIEW", "Contains project-specific M10 blocker and context references; preserve internally and exclude from public payload."]],
  ["M16-PUBLIC-RELEASE-SAFETY-AUDIT.md", ["NEEDS_OWNER_REVIEW", "Historical bounded safety-audit evidence is superseded by M17/M19; retain internally, not as current public guidance."]],
  ["M16-RELEASE-READINESS-MATRIX.md", ["NEEDS_OWNER_REVIEW", "Historical M16 readiness statuses are superseded by M17/M19; retain as internal audit evidence."]],
  ["M17-DEPENDENCY-AND-LOCKFILE-REPORT.md", ["NEEDS_OWNER_REVIEW", "Candidate-specific dependency evidence is retained internally; the current README and M19 report provide release-facing information."]],
  ["M17-DEVELOPER-ONBOARDING-REVIEW.md", ["NEEDS_OWNER_REVIEW", "README review is historical evidence; current onboarding remains in the root README, so retain this report internally."]],
  ["M17-DISTRIBUTION-COMPLETENESS-REPORT.md", ["NEEDS_OWNER_REVIEW", "M17 inventory includes the sample now excluded by owner decision; retain internally as historical audit evidence."]],
  ["M17-END-TO-END-REPORT.md", ["NEEDS_OWNER_REVIEW", "M17 worktree status and validation evidence are historical; retain internally, not in the final public payload."]],
  ["M17-PUBLIC-RELEASE-SAFETY-REPORT.md", ["NEEDS_OWNER_REVIEW", "Historical safety and rights findings are superseded by the M19 owner declaration and review; retain internally."]],
  ["M17-RELEASE-READINESS-MATRIX.md", ["NEEDS_OWNER_REVIEW", "M17 readiness state is historical and not the current release decision; retain internally."]],
  ["M17-REPRODUCIBILITY-VALIDATION.md", ["NEEDS_OWNER_REVIEW", "M17 snapshot included the now-excluded proposed sample; retain internally and do not use as proof for the final payload."]],
  ["M17-ROOT-PACKAGING-IMPLEMENTATION.md", ["NEEDS_OWNER_REVIEW", "M17 packaging implementation report is historical candidate evidence; current public onboarding is in README, so retain internally."]],
  ["M18-WORKTREE-CLASSIFICATION.md", ["NEEDS_OWNER_REVIEW", "M18 owner-review classification is internal audit evidence; retain locally and exclude from the public payload."]],
  ["M18-RELEASE-CANDIDATE-MANIFEST.md", ["NEEDS_OWNER_REVIEW", "M18 conditional manifest is internal owner-review evidence; retain locally and exclude from the public payload."]],
  ["M18-EXCLUSION-MANIFEST.md", ["NEEDS_OWNER_REVIEW", "M18 exclusion and conditional sample decision are internal audit evidence; retain locally and exclude from the public payload."]],
  ["M18-SKILL-SAMPLE-OWNER-REVIEW.md", ["NEEDS_OWNER_REVIEW", "M18 proposed-skill review is internal validation evidence; retain locally and exclude from the public payload."]],
  ["M18-RIGHTS-AND-PROVENANCE-REVIEW.md", ["NEEDS_OWNER_REVIEW", "M18 rights and provenance review is internal evidence, superseded by the M19 owner declaration; retain locally."]],
  ["M18-PROTECTED-CONTENT-INTEGRITY.md", ["NEEDS_OWNER_REVIEW", "M18 protected-file hash evidence is internal audit history; retain locally and exclude from the public payload."]],
  ["M18-COMMIT-AUTHORIZATION-PLAN.md", ["NEEDS_OWNER_REVIEW", "M18 commit plan is internal owner-review history; retain locally and exclude from the public payload."]],
  ["M18-END-TO-END-REPORT.md", ["NEEDS_OWNER_REVIEW", "M18 end-to-end owner-review report is internal history; retain locally and exclude from the public payload."]],
  ["M19-FINAL-RELEASE-MANIFEST.md", ["NEEDS_OWNER_REVIEW", "M19 final candidate manifest contains owner scope and authorization status; retain internally, exclude from public payload."]],
  ["M19-FINAL-EXCLUSION-MANIFEST.md", ["NEEDS_OWNER_REVIEW", "M19 exclusion inventory is internal audit evidence; retain internally, exclude from public payload."]],
  ["M19-HISTORICAL-EVIDENCE-CLASSIFICATION.md", ["NEEDS_OWNER_REVIEW", "M19 report classification and internal-source disposition are owner-review evidence; retain internally."]],
  ["M19-PUBLIC-PAYLOAD-VALIDATION.md", ["NEEDS_OWNER_REVIEW", "M19 bounded safety and integrity validation evidence is internal; retain locally and exclude from public payload."]],
  ["M19-PROTECTED-CONTENT-INTEGRITY.md", ["NEEDS_OWNER_REVIEW", "M19 protected-content hash comparison is internal audit evidence; retain locally and exclude from public payload."]],
  ["M19-ROOT-PACKAGING-REVIEW.md", ["NEEDS_OWNER_REVIEW", "M19 root packaging decision and historical installation evidence are internal review documentation."]],
  ["M19-PRE-COMMIT-VALIDATION.md", ["NEEDS_OWNER_REVIEW", "M19 pre-commit scope and COMMIT_NOT_AUTHORIZED status are internal owner-review evidence."]],
  ["M19-END-TO-END-REPORT.md", ["NEEDS_OWNER_REVIEW", "M19 end-to-end report contains owner declarations and commit scope; retain internally, exclude from public payload."]],
  ["M20-FINAL-SCOPE-RECONCILIATION.md", ["NEEDS_OWNER_REVIEW", "M20 scope reconciliation is internal owner-review evidence; retain locally and exclude from the public payload and M19's historical 242/101 counts."]],
  ["M20-PROTECTED-CONTENT-VERIFICATION.md", ["NEEDS_OWNER_REVIEW", "M20 protected-content hash verification is internal audit evidence; retain locally and exclude from the public payload and M19's historical 242/101 counts."]],
  ["M20-PACKAGING-CONSISTENCY-REPORT.md", ["NEEDS_OWNER_REVIEW", "M20 package/workspace consistency evidence is internal owner-review documentation; retain locally and exclude from the public payload and M19's historical 242/101 counts."]],
  ["M20-EXACT-COMMIT-PREVIEW.md", ["NEEDS_OWNER_REVIEW", "M20 exact staging preview is internal authorization-preparation evidence; retain locally and exclude from the public payload and M19's historical 242/101 counts."]],
  ["M20-POST-COMMIT-VALIDATION-PLAN.md", ["NEEDS_OWNER_REVIEW", "M20 post-commit validation plan is internal authorization-preparation evidence; retain locally and exclude from the public payload and M19's historical 242/101 counts."]],
  ["M20-END-TO-END-REPORT.md", ["NEEDS_OWNER_REVIEW", "M20 end-to-end owner-review report is internal audit evidence; retain locally and exclude from the public payload and M19's historical 242/101 counts."]]
]);
const additions = new Map([
  ["research/D1-PRIV-privileged-test-authorization-plan-20261208.md", ["EXCLUDE_UNRELATED_OR_UNAPPROVED", "Unrelated project-specific privileged-test planning research, restored to resolve an internal reference and excluded from the interactive-3d-web-engineering distribution; planning content does not authorize tests."]],
  ["V1.2.1-RELEASE-NOTES-DRAFT.md", ["NEEDS_OWNER_REVIEW", "Internal v1.2.1 release-notes draft is excluded from the public payload."]],
  [".github/workflows/ake-universal-installer.yml", ["REQUIRED_PUBLIC_DISTRIBUTION", "Pinned GitHub Actions workflow validates the separately versioned legacy installer package."]],
  ["scripts/validate-agent-skill-discovery.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Automated validation for approved Codex and GitHub Copilot skill metadata, discovery paths, and byte-identical mirrors."]],
  ["scripts/run-release-validation.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Runs the fixed local release-validation allowlist and records source-bound execution evidence."]],
  ["skill-engine/src/approved-skill-baseline.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Validates immutable content and mirror baselines for the previously approved Agent Skills."]],
  ["skill-engine/src/approved-skill-baseline.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Records the fixed pre-promotion baseline for existing approved skill registrations and package hashes."]],
  ["skill-engine/test/approved-skill-baseline.test.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Regression coverage for immutable prior-skill package contents and release-scope enforcement."]],
  ["06-audit/APPROVED-AGENT-SKILLS-20261206.json", ["OPTIONAL_PUBLIC_DOCUMENTATION", "Owner approval, provenance, license, dependency, and host-scope record for the original six approved Agent Skills."]],
  ["06-audit/APPROVED-AGENT-SKILLS-20261208.json", ["OPTIONAL_PUBLIC_DOCUMENTATION", "Owner authorization, provenance, security review, host scope, compatibility limits, and rollback record for read-only-change-review."]],
  ["06-audit/APPROVED-AGENT-SKILLS-20261208-CODEBASE-MAP-REVIEW.json", ["OPTIONAL_PUBLIC_DOCUMENTATION", "Owner authorization, provenance, review-only scope, pending-architecture boundary, compatibility limits, and rollback record for codebase-map-architecture-review."]],
  ["package.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Root npm workspace manifest for centralized installation and aggregate developer commands."]],
  ["package-lock.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Root npm lockfile for reproducible workspace installation."]],
  ["skill-engine/package.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Workspace package manifest for Universal Skills Engine source, tests, and checks."]],
  ["knowledge-updater/README.md", ["REQUIRED_PUBLIC_DISTRIBUTION", "Required package documentation for Knowledge Updater setup, retrieval, MCP, and privacy boundaries."]],
  ["intelligence-engine/README.md", ["REQUIRED_PUBLIC_DISTRIBUTION", "Required package documentation for the experimental Intelligence Engine library and its approval boundaries."]],
  ["scripts/generate-release-integrity.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Reproducibly generates and checks file-level distribution hashes and the release integrity inventory."]],
  ["universal-installer/src/project-start.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Interactive sibling-project setup and shared Agent Knowledge Engine MCP connection workflow."]],
  ["universal-installer/test/project-start.test.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Regression coverage for project creation, agent configuration, safe merges, reruns, and failure handling."]],
  ["06-audit/AI-SKILLS-DISTRIBUTION-VALIDATION-20261205.md", ["OPTIONAL_PUBLIC_DOCUMENTATION", "Sanitized observed fresh-copy validation report for the unreleased candidate distribution."]],
  ["07-evaluation/retrieval-benchmark-v1/results-20261205-final-snapshot.json", ["REQUIRED_PUBLIC_DISTRIBUTION", "Reproduced v1 benchmark results for the current candidate corpus snapshot, including source hashes and per-category metrics."]]
]);
const requiredAbsentExclusions = new Map([
  ["skill-library/skills/read-only-change-review/SKILL.md", {
    classification: "EXCLUDE_UNRELATED_OR_UNAPPROVED",
    rationale: "Owner-directed exclusion of a proposed, unapproved engine sample; retain source and validation evidence internally, with no public or host-discoverable package."
  }],
  ["skill-library/skills/read-only-change-review/skill.json", {
    classification: "EXCLUDE_UNRELATED_OR_UNAPPROVED",
    rationale: "Owner-directed exclusion of a proposed, unapproved engine sample; retain source and validation evidence internally, with no public or host-discoverable package."
  }],
  ...[
    "README.md",
    "change-log.md",
    "implementation-plan.md",
    "requirements-register.md"
  ].map((file) => [
    `05-project-context/projects/m10-windows-provider-prototype/${file}`,
    {
      classification: "EXCLUDE_PRIVATE_OR_RUNTIME",
      rationale: "Project-specific context for an isolated prototype or implementation workflow; not reusable public canonical knowledge."
    }
  ])
]);

function hash(content) {
  return createHash("sha256").update(content).digest("hex");
}

function integrityModeForPath(relativePath) {
  const name = path.posix.basename(relativePath);
  return textExtensions.has(path.posix.extname(name).toLowerCase()) ||
    textFileNames.has(name) ||
    (relativePath.startsWith("project-bootstrap/templates/gitignore/") && !name.includes("."))
    ? "text-lf"
    : "binary";
}

function integrityBytes(content, mode) {
  if (mode === "binary") return content;
  if (mode !== "text-lf") throw new Error(`Unknown integrity mode: ${mode}`);
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content);
  return Buffer.from(text.replace(/\r\n/g, "\n"), "utf8");
}

function isIgnoredRuntimePath(relativePath) {
  return relativePath.split("/").some((part) => ignoredDirectoryNames.has(part));
}

async function listReleaseEvidenceFiles(relativeDirectory = releaseEvidencePrefix.slice(0, -1)) {
  const { absolutePath, info } = await inspectRepositoryPath(root, relativeDirectory);
  if (!info.isDirectory()) throw new Error(`Release-evidence path is not a directory: ${relativeDirectory}`);
  const entries = await readdir(absolutePath, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relativePath = normalizeRepositoryRelativePath(`${relativeDirectory}/${entry.name}`);
    const inspected = await inspectRepositoryPath(root, relativePath);
    if (inspected.info.isDirectory()) files.push(...await listReleaseEvidenceFiles(relativePath));
    else if (inspected.info.isFile()) files.push(relativePath);
    else throw new Error(`Release-evidence entry must be a regular file or directory: ${relativePath}`);
  }
  return files;
}

function validateReleaseEvidenceInventory(manifest, files) {
  if (!Array.isArray(manifest?.files)) throw new Error("Distribution manifest files must be an array.");
  const seenPaths = new Set();
  for (const entry of manifest.files) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("Distribution manifest entries must be objects.");
    }
    normalizeRepositoryRelativePath(entry.path);
    if (seenPaths.has(entry.path)) throw new Error(`Duplicate distribution manifest path: ${entry.path}`);
    seenPaths.add(entry.path);
  }

  const archiveEntries = manifest.files.filter((entry) => entry.path.startsWith(releaseEvidencePrefix));
  if (archiveEntries.length !== expectedReleaseEvidenceCount) {
    throw new Error(`Approved release-evidence inventory must contain exactly ${expectedReleaseEvidenceCount} entries, found ${archiveEntries.length}.`);
  }
  for (const entry of archiveEntries) {
    if (entry.classification !== "NEEDS_OWNER_REVIEW") {
      throw new Error(`Release-evidence entry must be classified NEEDS_OWNER_REVIEW: ${entry.path}`);
    }
  }

  const expectedPaths = new Set(archiveEntries.map((entry) => entry.path));
  const actualPaths = new Set(files);
  const missing = [...expectedPaths].filter((file) => !actualPaths.has(file));
  const unexpected = [...actualPaths].filter((file) => !expectedPaths.has(file));
  if (missing.length || unexpected.length) {
    throw new Error(`Release-evidence inventory mismatch (missing: ${missing.join(", ") || "none"}; unexpected: ${unexpected.join(", ") || "none"}).`);
  }
  return expectedPaths;
}

async function readJson(relativePath) {
  const { absolutePath, info } = await inspectRepositoryPath(root, relativePath);
  if (!info.isFile()) throw new Error(`Expected a regular JSON file: ${relativePath}`);
  return JSON.parse(await readFile(absolutePath, "utf8"));
}

async function writeJson(relativePath, value) {
  const { absolutePath, info } = await inspectRepositoryPath(root, relativePath);
  if (!info.isFile()) throw new Error(`Refusing to overwrite a non-regular file: ${relativePath}`);
  await writeFile(absolutePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function actualEntry(relativePath, classification) {
  const { absolutePath, info } = await inspectRepositoryPath(root, relativePath);
  if (!info.isFile()) throw new Error(`Distribution entry is not a regular file: ${relativePath}`);
  const integrity_mode = integrityModeForPath(relativePath);
  const content = integrityBytes(await readFile(absolutePath), integrity_mode);
  return { path: relativePath, size_bytes: content.byteLength, sha256: hash(content), classification, integrity_mode };
}

function validateBaselineSkillPaths(rootManifest, baselineManifest) {
  const currentBaseline = rootManifest.agent_skills;
  const committedBaseline = baselineManifest.agent_skills;
  if (!Array.isArray(currentBaseline) || !Array.isArray(committedBaseline)) {
    throw new Error("MANIFEST.json must declare baseline Agent Skill paths.");
  }
  const ids = new Set();
  for (const skillFile of currentBaseline) {
    normalizeRepositoryRelativePath(skillFile);
    const match = skillFile.match(/^\.agents\/skills\/([a-z0-9]+(?:-[a-z0-9]+)*)\/SKILL\.md$/);
    if (!match || ids.has(match[1])) throw new Error(`Invalid or duplicate baseline Agent Skill path: ${skillFile}`);
    ids.add(match[1]);
  }
  if (JSON.stringify([...currentBaseline].sort()) !== JSON.stringify([...committedBaseline].sort())) {
    throw new Error("Baseline Agent Skill registrations changed during the authorized 3D-only promotion.");
  }
  return ids;
}

async function loadReleaseContext() {
  const manifest = await readJson(distributionPath);
  const rootManifest = await readJson("MANIFEST.json");
  if (!Array.isArray(manifest.files)) throw new Error("Distribution manifest files must be an array.");
  if (!Array.isArray(rootManifest.approved_agent_skills_records) ||
      !Array.isArray(rootManifest.root_files)) {
    throw new Error("MANIFEST.json must declare approval records and root files.");
  }
  if (rootManifest.public_distribution_manifest !== distributionPath ||
      !rootManifest.root_files.includes(distributionPath)) {
    throw new Error(`MANIFEST.json must reference the canonical distribution manifest path: ${distributionPath}`);
  }

  const baselineManifest = JSON.parse(execFileSync("git", ["show", "HEAD:MANIFEST.json"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  }));
  const baselineIds = validateBaselineSkillPaths(rootManifest, baselineManifest);
  const expectedSkills = expectedApprovedSkillsFromManifest(rootManifest);
  const committedApprovedNames = new Set(expectedApprovedSkillsFromManifest(baselineManifest).map(({ name }) => name));
  const currentApprovedNames = new Set(expectedSkills.map(({ name }) => name));
  for (const name of committedApprovedNames) {
    if (!currentApprovedNames.has(name)) throw new Error(`Existing approved Agent Skill was removed: ${name}`);
  }
  const newlyApproved = [...currentApprovedNames].filter((name) => !committedApprovedNames.has(name));
  if (newlyApproved.some((name) => name !== "interactive-3d-web-engineering") ||
      !currentApprovedNames.has("interactive-3d-web-engineering")) {
    throw new Error("Only interactive-3d-web-engineering may be newly registered in this release scope.");
  }
  for (const { name } of expectedSkills) {
    if (baselineIds.has(name)) throw new Error(`Approved Agent Skill overlaps baseline skill registration: ${name}`);
  }

  const recordPaths = rootManifest.approved_agent_skills_records;
  if (new Set(recordPaths).size !== recordPaths.length) {
    throw new Error("MANIFEST.json contains duplicate approval record paths.");
  }
  const rootFiles = new Set(rootManifest.root_files);
  const approvalRecords = [];
  for (const recordPath of recordPaths) {
    normalizeRepositoryRelativePath(recordPath);
    if (!rootFiles.has(recordPath)) throw new Error(`Approval record is not declared in MANIFEST.json root_files: ${recordPath}`);
    approvalRecords.push({ path: recordPath, record: await readJson(recordPath) });
  }
  assertValidApprovalRecordCoverage(approvalRecords, expectedSkills);
  await assertApprovedSkillBaseline(root, rootManifest);

  const approvedSkillDirectories = new Set();
  const approvedSkillRecords = new Set(recordPaths);
  const approvedSkillSourceFiles = new Set();
  for (const expected of expectedSkills) {
    approvedSkillDirectories.add(path.posix.dirname(expected.canonical_skill_file));
    approvedSkillDirectories.add(expected.copilot_mirror_path.slice(0, -1));
  }
  for (const { record } of approvalRecords) {
    for (const skill of approvalRecordMembers(record)) {
      for (const field of ["candidate_skill_file", "source_reference", "evaluation_reference"]) {
        if (skill[field] === undefined) continue;
        const sourceFile = normalizeRepositoryRelativePath(skill[field]);
        approvedSkillSourceFiles.add(sourceFile);
      }
    }
  }
  const roots = [...approvedSkillDirectories].sort();
  for (let index = 0; index < roots.length; index += 1) {
    for (const other of roots.slice(index + 1)) {
      if (roots[index] === other || roots[index].startsWith(`${other}/`) || other.startsWith(`${roots[index]}/`)) {
        throw new Error(`Overlapping approved Agent Skill roots: ${roots[index]} and ${other}`);
      }
    }
  }
  return { manifest, rootManifest, expectedSkills, approvedSkillDirectories, approvedSkillRecords, approvedSkillSourceFiles };
}

async function buildDistributionManifest() {
  const context = await loadReleaseContext();
  const { manifest, rootManifest, approvedSkillDirectories, approvedSkillRecords, approvedSkillSourceFiles } = context;
  const previousEntries = manifest.files;
  const previous = new Map();
  for (const entry of previousEntries) {
    normalizeRepositoryRelativePath(entry.path);
    if (previous.has(entry.path)) throw new Error(`Duplicate distribution manifest path: ${entry.path}`);
    previous.set(entry.path, entry);
  }
  const paths = (await discoverTrackedRegularFiles(root)).filter((file) => {
    const isUnselectedWorktreeFile = unselectedWorktreeRoots.some((directory) => file.startsWith(directory));
    if (!isUnselectedWorktreeFile) return true;
    return previous.has(file) || updates.has(file) || additions.has(file) ||
      [...approvedSkillDirectories].some((directory) => file.startsWith(`${directory}/`)) ||
      approvedSkillRecords.has(file) || approvedSkillSourceFiles.has(file);
  }).sort();
  const expectedReleaseEvidencePaths = validateReleaseEvidenceInventory(manifest, await listReleaseEvidenceFiles());
  const current = new Set(paths);
  const approvedRenames = new Map([
    ["06-audit/APPROVED-CODEX-SKILLS-20261206.json", "06-audit/APPROVED-AGENT-SKILLS-20261206.json"]
  ]);
  for (const [source, destination] of approvedRenames) {
    if (previous.has(source) && !current.has(destination)) {
      throw new Error(`Approved manifest rename target is missing: ${destination}`);
    }
  }
  const migratableOwnerReviewRoot = (file) => expectedReleaseEvidencePaths.has(`${releaseEvidencePrefix}${file}`);
  const missingPublic = [...previous.keys()].filter((file) =>
    !current.has(file) && !migratableOwnerReviewRoot(file) && !approvedRenames.has(file) &&
    distributable.has(previous.get(file)?.classification)
  );
  if (missingPublic.length) {
    throw new Error(`Public distribution files are missing from the candidate worktree: ${missingPublic.join(", ")}`);
  }
  const absentExcludedEntries = [...previous.values()]
    .filter((entry) => !current.has(entry.path) && !distributable.has(entry.classification) &&
      (entry.classification === "EXCLUDE_PRIVATE_OR_RUNTIME" && isIgnoredRuntimePath(entry.path) ||
        requiredAbsentExclusions.has(entry.path)))
    .map((entry) => {
      const requiredExclusion = requiredAbsentExclusions.get(entry.path);
      return {
        ...entry,
        ...(requiredExclusion || {}),
        integrity_mode: integrityModeForPath(entry.path),
        size_bytes: null,
        sha256: null
      };
    });
  for (const [file, exclusion] of requiredAbsentExclusions) {
    if (!current.has(file) && !previous.has(file)) {
      absentExcludedEntries.push({
        path: file,
        ...exclusion,
        integrity_mode: integrityModeForPath(file),
        size_bytes: null,
        sha256: null
      });
    }
  }

  const files = [];
  for (const file of paths) {
    const prior = previous.get(file);
    const update = updates.get(file);
    const addition = additions.get(file);
    const runtime = file.startsWith(".knowledge-updater/") || file.startsWith(".ai-skills-brain/");
    const experiment = file.startsWith("07-evaluation/real-agent-knowledge-delivery/");
    const projectContextPrototype = file.startsWith("05-project-context/projects/");
    const privateMilestone = /^(?:M9|M10|M11|M12|M13)-.+\.md$/.test(file);
    const internalReleaseMilestone = /^(?:M16|M17|M18|M19|M20|M21|M22|M23|M24)-.+\.md$/.test(file);
    const archivedReleaseEvidence = expectedReleaseEvidencePaths.has(file);
    const ownerTrustArchitecture = file === "OWNER-TRUST-ARCHITECTURE.md";
    const publicMilestone = /^(?:M14|M15|M16|M17)-.+\.md$/.test(file);
    const requiredEngine = file.startsWith("skill-engine/") || file.startsWith("skill-library/");
    const legacyInstaller = file.startsWith("ake-universal-installer/");
    const architectureDocumentation = file === "UNIVERSAL-SKILLS-ENGINE-ARCHITECTURE.md";
    const candidateSkill = [...approvedSkillDirectories].some((directory) => file.startsWith(`${directory}/`));
    const approvedSkillRecord = approvedSkillRecords.has(file);
    const approvedSkillSource = approvedSkillSourceFiles.has(file);
    let entry;
    if (archivedReleaseEvidence) {
      entry = {
        ...prior,
        path: file,
        classification: "NEEDS_OWNER_REVIEW",
        rationale: "Internal M16-M23 release-review evidence or the v1.2.1 release-notes draft is retained outside the public payload."
      };
    } else if (update) {
      entry = { path: file, classification: update[0], rationale: update[1] };
    } else if (addition) {
      entry = { path: file, classification: addition[0], rationale: addition[1] };
    } else if (approvedSkillRecord) {
      entry = {
        path: file,
        classification: "OPTIONAL_PUBLIC_DOCUMENTATION",
        rationale: "Owner approval, provenance, host scope, compatibility limits, and rollback record for a registered Agent Skill."
      };
    } else if (approvedSkillSource) {
      entry = {
        path: file,
        classification: "OPTIONAL_PUBLIC_DOCUMENTATION",
        rationale: "Accepted candidate source, source notes, or evaluation retained as provenance for a registered Agent Skill."
      };
    } else if (projectContextPrototype) {
      entry = {
        path: file,
        classification: "EXCLUDE_PRIVATE_OR_RUNTIME",
        rationale: "Project-specific context for an isolated prototype or implementation workflow; not reusable public canonical knowledge."
      };
    } else if (privateMilestone || ownerTrustArchitecture) {
      entry = {
        path: file,
        classification: "EXCLUDE_PRIVATE_OR_RUNTIME",
        rationale: "Historical milestone or production-trust architecture evidence contains workstation, host, or owner-decision context and remains outside public distribution until separately sanitized."
      };
    } else if (internalReleaseMilestone) {
      entry = {
        path: file,
        classification: "NEEDS_OWNER_REVIEW",
        rationale: "Internal M16-M24 release-review evidence is retained outside the public payload."
      };
    } else if (publicMilestone) {
      entry = {
        path: file,
        classification: "OPTIONAL_PUBLIC_DOCUMENTATION",
        rationale: "Sanitized milestone evidence documenting implementation status, limitations, and validation results."
      };
    } else if (legacyInstaller || requiredEngine || architectureDocumentation) {
      entry = {
        path: file,
        classification: "REQUIRED_PUBLIC_DISTRIBUTION",
        rationale: legacyInstaller
          ? "Separately versioned legacy installer package retained in the source repository with its own documented limits."
          : "Repository implementation, schema, test, package, or architecture component required for the documented Universal Skills Engine."
      };
    } else if (runtime) {
      entry = { path: file, classification: "EXCLUDE_PRIVATE_OR_RUNTIME", rationale: "Ignored local index, cache, or retrieval runtime state; never part of the public distribution." };
    } else if (experiment) {
      entry = { path: file, classification: "EXCLUDE_UNRELATED_OR_UNAPPROVED", rationale: "Unaccepted real-agent experiment; each arm is a TODO implementation whose six-test suite fails." };
    } else if (candidateSkill) {
      entry = {
        path: file,
        classification: "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS",
        rationale: "Owner-approved; canonical Codex skill and byte-identical GitHub Copilot skill distribution."
      };
    } else {
      entry = prior;
    }
    if (!entry) throw new Error(`Unclassified candidate file; review and add an explicit classification: ${file}`);
    if (!classes.has(entry.classification)) throw new Error(`Unknown classification for ${file}: ${entry.classification}`);
    const { absolutePath, info } = await inspectRepositoryPath(root, file);
    if (!info.isFile()) throw new Error(`Candidate entry is not a regular file: ${file}`);
    const integrity_mode = integrityModeForPath(file);
    const content = integrityBytes(await readFile(absolutePath), integrity_mode);
    const isPayloadFile = distributable.has(entry.classification) &&
      file !== distributionPath && file !== integrityPath;
    files.push({
      ...entry,
      integrity_mode,
      size_bytes: isPayloadFile ? content.byteLength : null,
      sha256: isPayloadFile ? hash(content) : null
    });
  }
  files.push(...absentExcludedEntries);
  files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);

  const counts = Object.fromEntries([...classes].map((classification) => [
    classification,
    files.filter((entry) => entry.classification === classification).length
  ]));
  const candidateManifest = {
    ...manifest,
    files,
    generated_date: new Date().toISOString().slice(0, 10),
    purpose: "File-level classification of the current candidate snapshot for public developer distribution and approved Codex and GitHub Copilot Agent Skills.",
    scope: "Known classified files tracked in the committed Git tree, plus explicit required exclusions and previously recorded runtime exclusions absent from the clone. New untracked files are never release inventory inputs. New tracked files under docs/architecture/, research/, and stage1d-planning/ are omitted unless individually classified or registered; excludes .git internals, node_modules, and local .knowledge-updater/.ai-skills-brain runtime caches.",
    approved_agent_skills_records: rootManifest.approved_agent_skills_records.map((recordPath) => path.posix.basename(recordPath)),
    file_count: files.length,
    classes: [...classes],
    classification_counts: counts,
    snapshot_warning: "This inventory records explicitly classified candidate files and registered skill sources. Unclassified worktree files are not publication evidence. Explicit excluded or owner-review entries may be retained even when their source files are absent; such records are not proof that the files exist in a remote clone or are approved for publication.",
    self_hash_note: "The file-level manifest and RELEASE-INTEGRITY-MANIFEST.json are not self-hashed here; the release inventory separately hashes this manifest.",
    hash_policy: "Known UTF-8 text files use CRLF-to-LF canonical bytes; binary and unrecognized file types use exact raw bytes. SHA-256 and size are recorded for required, optional, and approved Codex/Copilot public files, except the two inventory files to avoid self-reference. Owner-review and excluded files have null SHA-256."
  };
  delete candidateManifest.approved_agent_skills_record;
  delete candidateManifest.approved_codex_only_agent_skills_record;
  return {
    manifest: candidateManifest,
    rootManifest,
    expectedSkills: context.expectedSkills,
    currentPaths: paths
  };
}

function expectedSkillInventory(rootManifest) {
  return {
    discovered_directory_count: rootManifest.agent_skills.length +
      rootManifest.approved_agent_skills.length +
      rootManifest.copilot_skill_mirrors.length,
    approved_baseline: rootManifest.agent_skills,
    approved_agent_skills: rootManifest.approved_agent_skills,
    copilot_skill_mirrors: rootManifest.copilot_skill_mirrors
  };
}

async function writeReleaseInventory(manifest, rootManifest) {
  const release = await readJson(integrityPath);
  const files = [];
  for (const entry of manifest.files) {
    if (!distributable.has(entry.classification) || entry.path === integrityPath) continue;
    files.push(await actualEntry(entry.path, entry.classification));
  }
  files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  const required = manifest.files.filter((entry) =>
    entry.classification === "REQUIRED_PUBLIC_DISTRIBUTION" && entry.path !== integrityPath);
  const optional = manifest.files.filter((entry) =>
    entry.classification === "OPTIONAL_PUBLIC_DOCUMENTATION" && entry.path !== integrityPath);
  const approvedSkills = manifest.files.filter((entry) =>
    entry.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS" && entry.path !== integrityPath);
  release.generated_date = new Date().toISOString().slice(0, 10);
  release.remote_verification = "NOT_VERIFIED_BY_LOCAL_INTEGRITY_CHECK";
  release.candidate_status = "POST_COMMIT_VALIDATION_REQUIRED";
  delete release.validation_results;
  delete release.validation_results_date;
  delete release.validation_evidence;
  release.inventory_scope = "Regular files classified REQUIRED_PUBLIC_DISTRIBUTION, OPTIONAL_PUBLIC_DOCUMENTATION, or APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS in the candidate snapshot; excludes local runtime caches, owner-review, secret/sensitive, MOPA, unrelated/unapproved files, .git/**, node_modules/**, and this inventory itself.";
  release.self_hash_note = "This inventory does not hash itself. The file-level classification manifest omits its hash for the same non-recursive-integrity reason.";
  release.self_hash_excluded = true;
  release.file_count = files.length;
  release.total_bytes = files.reduce((total, entry) => total + entry.size_bytes, 0);
  release.required_file_count = required.length;
  release.optional_file_count = optional.length;
  release.approved_skill_file_count = approvedSkills.length;
  delete release.required_runtime_and_documentation_files;
  delete release.approved_codex_only_agent_skill_files;
  release.required_public_distribution_files = required.map((entry) => entry.path);
  release.optional_public_documentation_files = optional.map((entry) => entry.path);
  release.approved_agent_skill_files = approvedSkills.map((entry) => entry.path);
  release.skills = expectedSkillInventory(rootManifest);
  release.files = files;
  await writeJson(integrityPath, release);
}

async function updateInventory() {
  const { manifest, rootManifest } = await buildDistributionManifest();
  await writeJson(distributionPath, manifest);
  await writeReleaseInventory(manifest, rootManifest);
  return manifest;
}

async function checkInventory(evidenceArtifactPath) {
  const { manifest: expectedManifest, rootManifest, currentPaths } = await buildDistributionManifest();
  const manifest = await readJson(distributionPath);
  const release = await readJson(integrityPath);
  validateReleaseEvidenceInventory(manifest, await listReleaseEvidenceFiles());
  validateDistributionCompleteness(
    expectedManifest.files.filter((entry) => currentPaths.includes(entry.path))
      .map(({ path: filePath, classification }) => ({ path: filePath, classification })),
    manifest.files,
    {
      distributableClassifications: [...distributable],
      allowedMissingPaths: [
        ...requiredAbsentExclusions.keys(),
        ...manifest.files
          .filter((entry) => entry.classification === "EXCLUDE_PRIVATE_OR_RUNTIME" &&
            isIgnoredRuntimePath(entry.path))
          .map((entry) => entry.path)
      ]
    }
  );
  if (manifest.file_count !== manifest.files.length) throw new Error("Distribution manifest file count is inconsistent.");
  if (JSON.stringify(manifest.classes) !== JSON.stringify([...classes])) {
    throw new Error("Distribution manifest classification list is inconsistent.");
  }
  for (const classification of classes) {
    const count = manifest.files.filter((entry) => entry.classification === classification).length;
    if (manifest.classification_counts?.[classification] !== count) {
      throw new Error(`Distribution manifest classification count is inconsistent: ${classification}`);
    }
  }
  for (const expected of expectedManifest.files) {
    const actual = manifest.files.find((entry) => entry.path === expected.path);
    if (!actual || actual.classification !== expected.classification) {
      throw new Error(`Distribution manifest classification is stale or unexpected: ${expected.path}`);
    }
    if (distributable.has(actual.classification) && actual.path !== distributionPath && actual.path !== integrityPath) {
      if (actual.sha256 !== expected.sha256 || actual.size_bytes !== expected.size_bytes ||
          actual.integrity_mode !== expected.integrity_mode) {
        throw new Error(`Distribution manifest hash mismatch: ${actual.path}`);
      }
    }
  }
  const releaseByPath = new Map();
  for (const entry of release.files || []) {
    normalizeRepositoryRelativePath(entry.path);
    if (releaseByPath.has(entry.path)) throw new Error(`Duplicate release inventory path: ${entry.path}`);
    releaseByPath.set(entry.path, entry);
  }
  const expectedPaths = new Set();
  for (const entry of manifest.files) {
    if (!classes.has(entry.classification)) throw new Error(`Unknown classification: ${entry.path}`);
    if (!distributable.has(entry.classification)) {
      if (releaseByPath.has(entry.path)) throw new Error(`Excluded file appears in release inventory: ${entry.path}`);
      continue;
    }
    if (entry.path === integrityPath) continue;
    expectedPaths.add(entry.path);
    const actual = await actualEntry(entry.path, entry.classification);
    const inventoryEntry = releaseByPath.get(entry.path);
    if (!inventoryEntry || inventoryEntry.classification !== entry.classification ||
        inventoryEntry.integrity_mode !== actual.integrity_mode ||
        inventoryEntry.sha256 !== actual.sha256 || inventoryEntry.size_bytes !== actual.size_bytes) {
      throw new Error(`Release integrity mismatch: ${entry.path}`);
    }
  }
  if (releaseByPath.has(integrityPath)) throw new Error("Release integrity manifest must exclude itself.");
  if (release.files.length !== expectedPaths.size) throw new Error("Release inventory contains missing or unexpected entries.");
  for (const file of releaseByPath.keys()) {
    if (!expectedPaths.has(file)) throw new Error(`Unexpected release inventory entry: ${file}`);
  }
  const totalBytes = release.files.reduce((total, entry) => total + entry.size_bytes, 0);
  if (release.file_count !== release.files.length || release.total_bytes !== totalBytes) {
    throw new Error("Release inventory count or size total is inconsistent.");
  }
  const required = manifest.files.filter((entry) =>
    entry.classification === "REQUIRED_PUBLIC_DISTRIBUTION" && entry.path !== integrityPath);
  const optional = manifest.files.filter((entry) =>
    entry.classification === "OPTIONAL_PUBLIC_DOCUMENTATION" && entry.path !== integrityPath);
  const approvedSkills = manifest.files.filter((entry) =>
    entry.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS" && entry.path !== integrityPath);
  if (release.required_file_count !== required.length ||
      release.optional_file_count !== optional.length ||
      release.approved_skill_file_count !== approvedSkills.length ||
      release.self_hash_excluded !== true) {
    throw new Error("Release inventory category totals or self-exclusion state are inconsistent.");
  }
  const expectedSkillPaths = expectedApprovedSkillsFromManifest(rootManifest);
  for (const entry of manifest.files) {
    if (entry.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS" &&
        !expectedSkillPaths.some(({ canonical_skill_file, copilot_mirror_path }) =>
          entry.path.startsWith(`${path.posix.dirname(canonical_skill_file)}/`) ||
          entry.path.startsWith(copilot_mirror_path))) {
      throw new Error(`Unregistered path cannot receive approved Agent Skill classification: ${entry.path}`);
    }
  }
  if (JSON.stringify(release.required_public_distribution_files) !== JSON.stringify(required.map((entry) => entry.path)) ||
      JSON.stringify(release.optional_public_documentation_files) !== JSON.stringify(optional.map((entry) => entry.path)) ||
      JSON.stringify(release.approved_agent_skill_files) !== JSON.stringify(approvedSkills.map((entry) => entry.path)) ||
      JSON.stringify(release.skills) !== JSON.stringify(expectedSkillInventory(rootManifest))) {
    throw new Error("Release inventory classifications do not match the reviewed distribution manifest.");
  }

  if (release.candidate_status !== "POST_COMMIT_VALIDATION_REQUIRED" ||
      release.validation_results !== undefined ||
      release.validation_results_date !== undefined ||
      release.validation_evidence !== undefined) {
    throw new Error("Integrity manifest must keep post-commit evidence external to the release tree.");
  }
  process.stdout.write(
    `Integrity check passed: ${required.length} required, ${optional.length} optional, ` +
    `${approvedSkills.length} approved-skill files; ${release.file_count} payload files, ` +
    `${release.total_bytes} bytes. Payload only; post-commit validation evidence is external. ` +
    "Integrity manifest self-excluded.\n"
  );
  if (evidenceArtifactPath) {
    const { verificationRun } = await verifyPostCommitEvidenceArtifact(root, evidenceArtifactPath);
    process.stdout.write(
      `Post-commit evidence independently verified: ${verificationRun.results.length} current commands passed.\n`
    );
  }
}

async function run() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") {
    process.stdout.write(
      "Usage:\n" +
      "  node scripts/generate-release-integrity.mjs\n" +
      "  node scripts/generate-release-integrity.mjs --check\n" +
      "  node scripts/generate-release-integrity.mjs --check --evidence-artifact <absolute-path>\n" +
      "  node scripts/run-release-validation.mjs --phase pre-commit|post-commit --output <absolute-path>\n" +
      "  node scripts/run-release-validation.mjs --verify <absolute-path>\n\n" +
      "Pre-commit evidence is diagnostic; only fresh, independently verified post-commit evidence can satisfy the local validation gate.\n"
    );
  } else if (args.length === 1 && args[0] === "--check") {
    await checkInventory();
  } else if (args.length === 3 && args[0] === "--check" && args[1] === "--evidence-artifact") {
    await checkInventory(args[2]);
  } else if (args.length) {
    throw new Error(`Unsupported release-integrity arguments: ${args.join(" ")}`);
  } else {
    const manifest = await updateInventory();
    const required = manifest.files.filter((entry) =>
      entry.classification === "REQUIRED_PUBLIC_DISTRIBUTION" && entry.path !== integrityPath).length;
    const optional = manifest.files.filter((entry) =>
      entry.classification === "OPTIONAL_PUBLIC_DOCUMENTATION" && entry.path !== integrityPath).length;
    const approvedSkills = manifest.files.filter((entry) =>
      entry.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS" && entry.path !== integrityPath).length;
    process.stdout.write(
      `Generated integrity for ${required} required, ${optional} optional, and ${approvedSkills} approved-skill files; ` +
      `${manifest.files.filter((entry) => distributable.has(entry.classification) && entry.path !== integrityPath).length} payload files total.`
    );
    process.stdout.write(" Integrity manifest self-excluded.\n");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    await run();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
