import { createHash } from "node:crypto";
import { lstat, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distributionPath = "06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json";
const integrityPath = "RELEASE-INTEGRITY-MANIFEST.json";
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
  ["skill-library/skills/read-only-change-review/SKILL.md", ["EXCLUDE_UNRELATED_OR_UNAPPROVED", "Preserved source copy remains internal; the owner-approved canonical package and Copilot mirror are distributed only from the approved host-discovery locations."]],
  ["skill-library/skills/read-only-change-review/skill.json", ["EXCLUDE_UNRELATED_OR_UNAPPROVED", "Preserved source metadata remains internal; the owner-approved canonical package and Copilot mirror are distributed only from the approved host-discovery locations."]],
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
  ["V1.2.1-RELEASE-NOTES-DRAFT.md", ["NEEDS_OWNER_REVIEW", "Internal v1.2.1 release-notes draft is excluded from the public payload."]],
  [".github/workflows/ake-universal-installer.yml", ["REQUIRED_PUBLIC_DISTRIBUTION", "Pinned GitHub Actions workflow validates the separately versioned legacy installer package."]],
  ["scripts/validate-agent-skill-discovery.mjs", ["REQUIRED_PUBLIC_DISTRIBUTION", "Automated validation for approved Codex and GitHub Copilot skill metadata, discovery paths, and byte-identical mirrors."]],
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
  ["skill-library/skills/read-only-change-review/SKILL.md", "Preserved source copy remains internal; the owner-approved canonical package and Copilot mirror are distributed only from the approved host-discovery locations."],
  ["skill-library/skills/read-only-change-review/skill.json", "Preserved source metadata remains internal; the owner-approved canonical package and Copilot mirror are distributed only from the approved host-discovery locations."]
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

function safePath(value) {
  if (typeof value !== "string" || !value || path.isAbsolute(value) || /^[A-Za-z]:/.test(value)) return false;
  return value.split(/[\\/]/).every((part) => part && part !== "." && part !== "..");
}

async function listRegularFiles(directory, relative = "") {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if ([".git", "node_modules", ".knowledge-updater", ".ai-skills-brain"].includes(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    const file = relative ? `${relative}/${entry.name}` : entry.name;
    const info = await lstat(absolute);
    if (info.isDirectory()) found.push(...await listRegularFiles(absolute, file));
    else if (info.isFile()) found.push(file);
  }
  return found;
}

async function listReleaseEvidenceFiles(relativeDirectory = releaseEvidencePrefix.slice(0, -1)) {
  const directory = path.join(root, ...relativeDirectory.split("/"));
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relativePath = `${relativeDirectory}/${entry.name}`;
    const absolutePath = path.join(root, ...relativePath.split("/"));
    const info = await lstat(absolutePath);
    if (info.isDirectory()) files.push(...await listReleaseEvidenceFiles(relativePath));
    else if (info.isFile()) files.push(relativePath);
    else throw new Error(`Release-evidence entry must be a regular file or directory: ${relativePath}`);
  }
  return files;
}

function validateReleaseEvidenceInventory(manifest, files) {
  const seenPaths = new Set();
  const duplicatePaths = new Set();
  for (const entry of manifest.files) {
    if (seenPaths.has(entry.path)) duplicatePaths.add(entry.path);
    seenPaths.add(entry.path);
  }
  if (duplicatePaths.size) {
    throw new Error(`Duplicate distribution manifest paths: ${[...duplicatePaths].join(", ")}`);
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
  return JSON.parse(await readFile(path.join(root, ...relativePath.split("/")), "utf8"));
}

async function writeJson(relativePath, value) {
  await writeFile(path.join(root, ...relativePath.split("/")), `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function actualEntry(relativePath, classification) {
  if (!safePath(relativePath)) throw new Error(`Unsafe distribution path: ${relativePath}`);
  const absolute = path.join(root, ...relativePath.split("/"));
  const info = await lstat(absolute);
  if (!info.isFile()) throw new Error(`Distribution entry is not a regular file: ${relativePath}`);
  const integrity_mode = integrityModeForPath(relativePath);
  const content = integrityBytes(await readFile(absolute), integrity_mode);
  return { path: relativePath, size_bytes: content.byteLength, sha256: hash(content), classification, integrity_mode };
}

async function updateInventory() {
  const manifest = await readJson(distributionPath);
  const rootManifest = await readJson("MANIFEST.json");
  const paths = (await listRegularFiles(root)).sort();
  const expectedReleaseEvidencePaths = validateReleaseEvidenceInventory(manifest, await listReleaseEvidenceFiles());
  const previous = new Map(manifest.files.map((entry) => [entry.path, entry]));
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
  // Missing excluded and owner-review paths remain explicit records, but are never exported or hashed.
  // Missing distributable paths still fail closed above.
  const absentExcludedEntries = [...previous.values()]
    .filter((entry) => !current.has(entry.path) && !distributable.has(entry.classification))
    .map((entry) => ({ ...entry, size_bytes: null, sha256: null }));
  for (const [file, rationale] of requiredAbsentExclusions) {
    if (!current.has(file) && !previous.has(file)) {
      absentExcludedEntries.push({
        path: file,
        classification: "EXCLUDE_UNRELATED_OR_UNAPPROVED",
        rationale,
        integrity_mode: integrityModeForPath(file),
        size_bytes: null,
        sha256: null
      });
    }
  }

  manifest.files = [];
  for (const file of paths) {
    let entry = previous.get(file);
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
    const candidateSkill = /^(?:\.agents|\.github)\/skills\/(?:project-evidence-documentation|web-color-system|web-content-clarity|web-responsive-design|web-typography|verified-engineering-workflow|read-only-change-review|codebase-map-architecture-review)\//.test(file);
    if (archivedReleaseEvidence) {
      entry = {
        path: file,
        classification: "NEEDS_OWNER_REVIEW",
        rationale: "Internal M16-M23 release-review evidence or the v1.2.1 release-notes draft is retained outside the public payload."
      };
    } else if (update) {
      entry = { path: file, classification: update[0], rationale: update[1] };
    } else if (addition) {
      entry = { path: file, classification: addition[0], rationale: addition[1] };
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
    } else if (!entry) {
      throw new Error(`Unclassified candidate file; review and add an explicit classification: ${file}`);
    }

    if (!classes.has(entry.classification)) throw new Error(`Unknown classification for ${file}: ${entry.classification}`);
    const absolute = path.join(root, ...file.split("/"));
    await lstat(absolute);
    entry.integrity_mode = integrityModeForPath(file);
    const content = integrityBytes(await readFile(absolute), entry.integrity_mode);
    entry.size_bytes = file === distributionPath || file === integrityPath
      ? null
      : content.byteLength;
    entry.sha256 = distributable.has(entry.classification) && file !== distributionPath && file !== integrityPath
      ? hash(content)
      : null;
    manifest.files.push(entry);
  }
  manifest.files.push(...absentExcludedEntries);
  manifest.files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);

  const counts = Object.fromEntries([...classes].map((classification) => [
    classification,
    manifest.files.filter((entry) => entry.classification === classification).length
  ]));
  manifest.generated_date = new Date().toISOString().slice(0, 10);
  manifest.purpose = "File-level classification of the current candidate snapshot for public developer distribution and approved Codex and GitHub Copilot Agent Skills.";
  manifest.scope = "Regular candidate files present in this snapshot, plus retained explicit records for excluded or owner-review paths absent from the clone; excludes .git internals, node_modules, and local .knowledge-updater/.ai-skills-brain runtime caches.";
  manifest.approved_agent_skills_records = [
    "APPROVED-AGENT-SKILLS-20261206.json",
    "APPROVED-AGENT-SKILLS-20261208.json",
    "APPROVED-AGENT-SKILLS-20261208-CODEBASE-MAP-REVIEW.json"
  ];
  delete manifest.approved_agent_skills_record;
  delete manifest.approved_codex_only_agent_skills_record;
  manifest.file_count = manifest.files.length;
  manifest.classes = [...classes];
  manifest.classification_counts = counts;
  manifest.snapshot_warning = "This inventory records the current candidate snapshot. Explicit excluded or owner-review entries may be retained even when their source files are absent; such records are not proof that the files exist in a remote clone or are approved for publication.";
  manifest.self_hash_note = "The file-level manifest and RELEASE-INTEGRITY-MANIFEST.json are not self-hashed here; the release inventory separately hashes this manifest.";
  manifest.hash_policy = "Known UTF-8 text files use CRLF-to-LF canonical bytes; binary and unrecognized file types use exact raw bytes. SHA-256 and size are recorded for required, optional, and approved Codex/Copilot public files, except the two inventory files to avoid self-reference. Owner-review and excluded files have null SHA-256.";
  await writeJson(distributionPath, manifest);
  await writeReleaseInventory(manifest, rootManifest);
  return manifest;
}

async function writeReleaseInventory(manifest, rootManifest) {
  const release = await readJson(integrityPath);
  const files = [];
  for (const entry of manifest.files) {
    if (!distributable.has(entry.classification) || entry.path === integrityPath) continue;
    files.push(await actualEntry(entry.path, entry.classification));
  }
  files.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  release.generated_date = new Date().toISOString().slice(0, 10);
  release.remote_verification = "NOT_VERIFIED_BY_LOCAL_INTEGRITY_CHECK";
  release.candidate_status = "RELEASE_GATES_PENDING";
  release.inventory_scope = "Regular files classified REQUIRED_PUBLIC_DISTRIBUTION, OPTIONAL_PUBLIC_DOCUMENTATION, or APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS in the candidate snapshot; excludes local runtime caches, owner-review, secret/sensitive, MOPA, unrelated/unapproved files, .git/**, node_modules/**, and this inventory itself.";
  release.self_hash_note = "This inventory does not hash itself. The file-level classification manifest omits its hash for the same non-recursive-integrity reason.";
  release.file_count = files.length;
  release.total_bytes = files.reduce((total, entry) => total + entry.size_bytes, 0);
  delete release.required_runtime_and_documentation_files;
  delete release.approved_codex_only_agent_skill_files;
  release.required_public_distribution_files = manifest.files
    .filter((entry) => entry.classification === "REQUIRED_PUBLIC_DISTRIBUTION")
    .map((entry) => entry.path);
  release.optional_public_documentation_files = manifest.files
    .filter((entry) => entry.classification === "OPTIONAL_PUBLIC_DOCUMENTATION")
    .map((entry) => entry.path);
  release.approved_agent_skill_files = manifest.files
    .filter((entry) => entry.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS")
    .map((entry) => entry.path);
  release.skills = {
    discovered_directory_count: (rootManifest.agent_skills || []).length +
      (rootManifest.approved_agent_skills || []).length +
      (rootManifest.copilot_skill_mirrors || []).length,
    approved_baseline: rootManifest.agent_skills || [],
    approved_agent_skills: rootManifest.approved_agent_skills || [],
    copilot_skill_mirrors: rootManifest.copilot_skill_mirrors || []
  };
  release.files = files;
  await writeJson(integrityPath, release);
}

async function checkInventory() {
  const manifest = await readJson(distributionPath);
  const rootManifest = await readJson("MANIFEST.json");
  const release = await readJson(integrityPath);
  validateReleaseEvidenceInventory(manifest, await listReleaseEvidenceFiles());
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
  const releaseByPath = new Map(release.files.map((entry) => [entry.path, entry]));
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
    if (!inventoryEntry || inventoryEntry.integrity_mode !== actual.integrity_mode ||
        inventoryEntry.sha256 !== actual.sha256 || inventoryEntry.size_bytes !== actual.size_bytes) {
      throw new Error(`Release integrity mismatch: ${entry.path}`);
    }
    if (entry.path !== distributionPath && entry.path !== integrityPath &&
        (entry.integrity_mode !== actual.integrity_mode ||
         entry.sha256 !== actual.sha256 || entry.size_bytes !== actual.size_bytes)) {
      throw new Error(`Distribution manifest hash mismatch: ${entry.path}`);
    }
  }
  if (release.files.length !== expectedPaths.size) throw new Error("Release inventory contains missing or unexpected entries.");
  for (const file of releaseByPath.keys()) {
    if (!expectedPaths.has(file)) throw new Error(`Unexpected release inventory entry: ${file}`);
  }
  if (release.file_count !== release.files.length ||
      release.total_bytes !== release.files.reduce((total, entry) => total + entry.size_bytes, 0)) {
    throw new Error("Release inventory count or size total is inconsistent.");
  }
  const required = manifest.files.filter((entry) => entry.classification === "REQUIRED_PUBLIC_DISTRIBUTION").map((entry) => entry.path);
  const optional = manifest.files.filter((entry) => entry.classification === "OPTIONAL_PUBLIC_DOCUMENTATION").map((entry) => entry.path);
  const approvedSkills = manifest.files
    .filter((entry) => entry.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS")
    .map((entry) => entry.path);
  const expectedSkillInventory = {
    discovered_directory_count: (rootManifest.agent_skills || []).length +
      (rootManifest.approved_agent_skills || []).length +
      (rootManifest.copilot_skill_mirrors || []).length,
    approved_baseline: rootManifest.agent_skills || [],
    approved_agent_skills: rootManifest.approved_agent_skills || [],
    copilot_skill_mirrors: rootManifest.copilot_skill_mirrors || []
  };
  if (JSON.stringify(release.required_public_distribution_files) !== JSON.stringify(required) ||
      JSON.stringify(release.optional_public_documentation_files) !== JSON.stringify(optional) ||
      JSON.stringify(release.approved_agent_skill_files) !== JSON.stringify(approvedSkills) ||
      JSON.stringify(release.skills) !== JSON.stringify(expectedSkillInventory)) {
    throw new Error("Release inventory classifications do not match the reviewed distribution manifest.");
  }
  process.stdout.write(`Integrity check passed: ${release.files.length} required/optional files, SHA-256 and sizes verified.\n`);
}

try {
  if (process.argv.includes("--check")) await checkInventory();
  else {
    const manifest = await updateInventory();
    process.stdout.write(`Generated integrity for ${manifest.classification_counts.REQUIRED_PUBLIC_DISTRIBUTION} required and ${manifest.classification_counts.OPTIONAL_PUBLIC_DOCUMENTATION} optional files.\n`);
  }
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
