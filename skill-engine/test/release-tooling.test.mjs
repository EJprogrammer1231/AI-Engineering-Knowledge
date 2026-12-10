import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseTestSummary } from "../../scripts/run-release-validation.mjs";
import {
  approvalRecordMembers,
  assertValidApprovalRecordCoverage,
  expectedApprovedSkillsFromManifest,
  validateApprovalRecord
} from "../src/approval-record.mjs";
import {
  inspectRepositoryPath,
  listRepositoryDirectoryEntries,
  normalizeRepositoryRelativePath,
  resolveRepositoryPath
} from "../src/repository-path.mjs";
import {
  POST_COMMIT_EVIDENCE_FORMAT,
  POST_COMMIT_EVIDENCE_VERSION,
  RELEASE_FINGERPRINT_ALGORITHM,
  RELEASE_FINGERPRINT_EXCLUSIONS,
  REQUIRED_VALIDATION_COMMANDS,
  VALIDATION_COMMAND_SPECS,
  assertValidationResultPassed,
  assertValidationPassed,
  computeDependencyStateFingerprint,
  computeReleasePayloadFingerprint,
  computeWorkingTreeFingerprint,
  createValidationEvidenceArtifact,
  discoverTrackedRegularFiles,
  discoverRegularFiles,
  executeValidationCommand,
  validateDistributionCompleteness,
  validateEvidenceArtifact,
  writeValidationEvidenceArtifact
} from "../src/release-evidence.mjs";

const sourceRevision = "a".repeat(40);
const fingerprint = "b".repeat(64);
const dependencyFingerprint = "c".repeat(64);
const timestamp = "2026-12-10T05:00:00.000Z";
const sourceState = {
  source_revision: sourceRevision,
  working_tree_fingerprint: fingerprint,
  dependency_state_fingerprint: dependencyFingerprint
};
const dependencyState = {
  algorithm: "sha256:length-framed-locked-dependency-files:v1",
  fingerprint: dependencyFingerprint,
  package_lock_sha256: "f".repeat(64),
  workspace_links: [],
  packages: [{
    name: "canonicalize",
    version: "2.1.0",
    resolved: "https://registry.npmjs.org/canonicalize/-/canonicalize-2.1.0.tgz",
    integrity: "sha512-test-integrity",
    file_count: 1
  }]
};
const currentTools = {
  tool_versions: { node: "v22.0.0", npm: "10.0.0", git: "git version 2.45.0" },
  environment: {
    platform: "win32",
    architecture: "x64",
    node_executable_sha256: "a".repeat(64),
    npm_executable_sha256: "b".repeat(64),
    git_executable_sha256: "c".repeat(64),
    package_lock_sha256: dependencyState.package_lock_sha256,
    dependency_state_fingerprint: dependencyFingerprint
  }
};
const currentState = {
  sourceRevision,
  fingerprint,
  dependencyStateFingerprint: dependencyFingerprint,
  dependencyState
};

async function makeTempRoot(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "release-tooling-"));
  t.after(async () => rm(root, { recursive: true, force: true }));
  return root;
}

function evidenceResult(command, index) {
  const specification = VALIDATION_COMMAND_SPECS.get(command);
  const testOutput = Buffer.from(
    "# tests 1\n# pass 1\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n",
    "utf8"
  );
  const stdout = command === "npm test" || command.startsWith("node --test ")
    ? testOutput
    : Buffer.alloc(0);
  const stderr = Buffer.alloc(0);
  return {
    run_id: "1cbe1b9b-a92a-4fb9-9dbb-6e8df2b1ad24",
    execution_id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    command,
    executable: specification.executable,
    args: specification.args,
    cwd: "repository-root",
    status: "PASS",
    exit_code: 0,
    started_at: timestamp,
    completed_at: timestamp,
    duration_ms: 0,
    source_state_before: sourceState,
    source_state_after: sourceState,
    stdout_base64: stdout.toString("base64"),
    stderr_base64: stderr.toString("base64"),
    stdout_sha256: createHash("sha256").update(stdout).digest("hex"),
    stderr_sha256: createHash("sha256").update(stderr).digest("hex"),
    stdout_bytes: stdout.byteLength,
    stderr_bytes: stderr.byteLength,
    ...(command === "npm test" || command.startsWith("node --test ")
      ? { tests: 1, passed: 1, failed: 0, skipped: 0, cancelled: 0, todo: 0 }
      : {})
  };
}

function validEvidenceArtifact() {
  return {
    format: POST_COMMIT_EVIDENCE_FORMAT,
    schema_version: POST_COMMIT_EVIDENCE_VERSION,
    phase: "post-commit",
    run_id: "1cbe1b9b-a92a-4fb9-9dbb-6e8df2b1ad24",
    started_at: timestamp,
    recorded_at: timestamp,
    source_revision: sourceRevision,
    working_tree_fingerprint: fingerprint,
    dependency_state_fingerprint: dependencyFingerprint,
    release_payload_fingerprint: "d".repeat(64),
    source_state_before: sourceState,
    source_state_after: sourceState,
    dependency_state: dependencyState,
    fingerprint_algorithm: RELEASE_FINGERPRINT_ALGORITHM,
    fingerprint_exclusions: RELEASE_FINGERPRINT_EXCLUSIONS,
    tool_state_before: currentTools,
    tool_state_after: currentTools,
    results: [...VALIDATION_COMMAND_SPECS.keys()].map(evidenceResult)
  };
}

function validateEvidence(artifact, state = currentState, now = new Date(timestamp), tools = currentTools) {
  return validateEvidenceArtifact(artifact, {
    sourceRevision: state.sourceRevision,
    fingerprint: state.fingerprint,
    dependencyStateFingerprint: state.dependencyStateFingerprint,
    dependencyState: state.dependencyState,
    payloadFingerprint: "d".repeat(64),
    toolState: tools
  }, now);
}

function validApprovalRecord(name = "interactive-3d-web-engineering") {
  return {
    status: "OWNER_APPROVAL_RESOLVED",
    approved_host_scope: "CODEX_AND_GITHUB_COPILOT",
    skill: {
      name,
      canonical_skill_file: `.agents/skills/${name}/SKILL.md`,
      copilot_mirror_path: `.github/skills/${name}/`,
      approval_status: "APPROVED",
      host_scope: "CODEX_AND_GITHUB_COPILOT",
      provenance: "Temporary fixture provenance.",
      license: "MIT"
    }
  };
}

const approved3d = {
  name: "interactive-3d-web-engineering",
  canonical_skill_file: ".agents/skills/interactive-3d-web-engineering/SKILL.md",
  copilot_mirror_path: ".github/skills/interactive-3d-web-engineering/",
  host_scope: "CODEX_AND_GITHUB_COPILOT"
};

test("caller-constructed PASS results cannot satisfy the runner-owned gate", () => {
  const fabricated = { run_id: "1cbe1b9b-a92a-4fb9-9dbb-6e8df2b1ad24", results: [] };
  assert.throws(() => assertValidationPassed(fabricated), /not produced by this process/i);
  assert.throws(() => createValidationEvidenceArtifact(fabricated, {
    phase: "post-commit",
    payloadFingerprint: "d".repeat(64)
  }), /trusted runner execution/i);
});

test("integrity verifier accepts a complete, byte-consistent post-commit evidence structure", () => {
  assert.equal(validateEvidence(validEvidenceArtifact()).length, REQUIRED_VALIDATION_COMMANDS.size);
});

test("fabricated output hashes are recomputed from captured bytes", () => {
  const artifact = validEvidenceArtifact();
  artifact.results[0].stdout_sha256 = "d".repeat(64);
  assert.throws(() => validateEvidence(artifact), /bytes or hash do not match/i);
});

test("altered captured output bytes are detected", () => {
  const artifact = validEvidenceArtifact();
  artifact.results[0].stdout_base64 = Buffer.from("altered output").toString("base64");
  assert.throws(() => validateEvidence(artifact), /bytes or hash do not match/i);
});

test("successful status with a non-zero exit code is rejected", () => {
  const artifact = validEvidenceArtifact();
  const result = artifact.results.find((entry) => entry.command === "npm run check");
  result.exit_code = 1;
  assert.throws(() => validateEvidence(artifact), /status does not match/i);
});

test("missing required command results are rejected", () => {
  const artifact = validEvidenceArtifact();
  artifact.results.pop();
  assert.throws(() => validateEvidence(artifact), /incomplete/i);
});

test("incomplete command records cannot pass", () => {
  const artifact = validEvidenceArtifact();
  delete artifact.results[0].stdout_base64;
  assert.throws(() => validateEvidence(artifact), /missing or malformed stdout/i);
});

test("zero-byte test output cannot be represented as a successful test run", () => {
  const artifact = validEvidenceArtifact();
  const result = artifact.results.find((entry) => entry.command === "npm test");
  result.stdout_base64 = "";
  result.stdout_sha256 = createHash("sha256").update(Buffer.alloc(0)).digest("hex");
  result.stdout_bytes = 0;
  assert.throws(() => validateEvidence(artifact), /output and test totals do not match/i);
});

test("a real fixed-command execution is accepted as runner-owned evidence", async () => {
  const result = await executeValidationCommand("node --check scripts/run-release-validation.mjs");
  assert.equal(result.exit_code, 0);
  assert.doesNotThrow(() => assertValidationResultPassed(result));
});

test("evidence bound to a different commit is rejected", () => {
  assert.throws(() => validateEvidence(validEvidenceArtifact(), {
    ...currentState,
    sourceRevision: "c".repeat(40)
  }), /different commit/i);
});

test("changed working-tree and payload fingerprints invalidate evidence", () => {
  const artifact = validEvidenceArtifact();
  assert.throws(() => validateEvidence(artifact, {
    ...currentState,
    fingerprint: "e".repeat(64)
  }), /different commit, source tree/i);
  artifact.release_payload_fingerprint = "f".repeat(64);
  assert.throws(() => validateEvidence(artifact), /payload fingerprint/i);
});

test("release payload fingerprint changes when its reviewed file inventory changes", () => {
  const first = [{
    path: "README.md",
    classification: "REQUIRED_PUBLIC_DISTRIBUTION",
    integrity_mode: "text-lf",
    sha256: "a".repeat(64),
    size_bytes: 10
  }];
  const fingerprintBefore = computeReleasePayloadFingerprint(first);
  const fingerprintAfter = computeReleasePayloadFingerprint([{
    ...first[0],
    sha256: "b".repeat(64)
  }]);
  assert.notEqual(fingerprintAfter, fingerprintBefore);
});

test("changed locked dependency fingerprints invalidate evidence", () => {
  const changedDependencyState = {
    ...dependencyState,
    fingerprint: "9".repeat(64)
  };
  assert.throws(() => validateEvidence(validEvidenceArtifact(), {
    ...currentState,
    dependencyStateFingerprint: changedDependencyState.fingerprint,
    dependencyState: changedDependencyState
  }), /different commit, source tree, or dependency state/i);
});

test("changed validation tools invalidate prior evidence", () => {
  const changedTools = {
    ...currentTools,
    tool_versions: { ...currentTools.tool_versions, npm: "11.20.0" }
  };
  assert.throws(() => validateEvidence(validEvidenceArtifact(), currentState, new Date(timestamp), changedTools),
    /toolchain/i);
});

test("stale post-commit evidence is rejected", () => {
  assert.throws(() => validateEvidence(
    validEvidenceArtifact(),
    currentState,
    new Date("2026-12-11T05:00:00.000Z")
  ), /stale/i);
});

test("untrusted evidence writes are rejected without changing the release tree", async (t) => {
  const root = await makeTempRoot(t);
  const external = await makeTempRoot(t);
  await writeFile(path.join(root, "release.txt"), "committed payload\n");
  const before = await computeWorkingTreeFingerprint(root);
  const evidencePath = path.join(external, "post-commit-evidence.json");
  await assert.rejects(
    writeValidationEvidenceArtifact(root, evidencePath, validEvidenceArtifact()),
    /only an unchanged artifact from the trusted validation runner/i
  );
  const after = await computeWorkingTreeFingerprint(root);
  assert.equal(after, before);
});

test("missing nested approval status fails validation", () => {
  const record = validApprovalRecord();
  delete record.skill.approval_status;
  assert.match(validateApprovalRecord(record).join(" "), /approval_status/i);
});

test("invalid nested approval scope fails validation", () => {
  const record = validApprovalRecord();
  record.skill.host_scope = "UNKNOWN";
  assert.match(validateApprovalRecord(record).join(" "), /host_scope/i);
});

test("duplicate approval members fail coverage validation", () => {
  const record = validApprovalRecord();
  record.skills = [record.skill, { ...record.skill }];
  delete record.skill;
  assert.equal(approvalRecordMembers(record).length, 2);
  assert.throws(() => assertValidApprovalRecordCoverage(
    [{ path: "approval.json", record }],
    [approved3d]
  ), /duplicate/i);
});

test("approval skill name and canonical path must agree", () => {
  const record = validApprovalRecord("interactive-3d-web-engineering");
  record.skill.canonical_skill_file = ".agents/skills/another-skill/SKILL.md";
  assert.match(validateApprovalRecord(record).join(" "), /canonical.*path|path.*name/i);
});

test("invalid approval cannot authorize an approved-skill payload entry", () => {
  const record = validApprovalRecord();
  record.skill.approval_status = "PROPOSED";
  assert.throws(() => assertValidApprovalRecordCoverage(
    [{ path: "approval.json", record }],
    [approved3d]
  ), /approval_status/i);
});

test("newly discovered eligible files cannot be omitted from the distribution manifest", async (t) => {
  const root = await makeTempRoot(t);
  const eligiblePath = ".agents/skills/interactive-3d-web-engineering/SOURCES.md";
  await mkdir(path.dirname(path.join(root, ...eligiblePath.split("/"))), { recursive: true });
  await writeFile(path.join(root, ...eligiblePath.split("/")), "source notes\n");
  const discovered = await discoverRegularFiles(root);
  assert.ok(discovered.includes(eligiblePath));
  assert.throws(() => validateDistributionCompleteness(
    [{ path: eligiblePath, classification: "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS" }],
    [],
    { distributableClassifications: ["APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS"] }
  ), /omitted candidate file/i);
});

test("tracked release inventory excludes unrelated untracked files and rejects missing tracked files", async (t) => {
  const root = await makeTempRoot(t);
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["config", "core.autocrlf", "false"], { cwd: root });
  await writeFile(path.join(root, "tracked.md"), "committed payload\n");
  execFileSync("git", ["add", "tracked.md"], { cwd: root });
  execFileSync("git", [
    "-c", "user.name=Release Fixture",
    "-c", "user.email=release-fixture@example.invalid",
    "commit", "--quiet", "-m", "fixture"
  ], { cwd: root });

  const untrackedPath = "05-project-context/projects/local-only/README.md";
  await mkdir(path.dirname(path.join(root, ...untrackedPath.split("/"))), { recursive: true });
  await writeFile(path.join(root, ...untrackedPath.split("/")), "untracked local context\n");

  const trackedPaths = await discoverTrackedRegularFiles(root);
  assert.deepEqual(trackedPaths, ["tracked.md"]);
  const discovered = trackedPaths.map((filePath) => ({
    path: filePath,
    classification: "OPTIONAL_PUBLIC_DOCUMENTATION"
  }));
  assert.doesNotThrow(() => validateDistributionCompleteness(
    discovered,
    discovered,
    { distributableClassifications: ["OPTIONAL_PUBLIC_DOCUMENTATION"] }
  ));
  assert.throws(() => validateDistributionCompleteness(
    discovered,
    [...discovered, {
      path: untrackedPath,
      classification: "EXCLUDE_PRIVATE_OR_RUNTIME"
    }],
    { distributableClassifications: ["OPTIONAL_PUBLIC_DOCUMENTATION"] }
  ), /unexpected manifest entry/i);

  await rm(path.join(root, "tracked.md"));
  await assert.rejects(discoverTrackedRegularFiles(root), /committed repository file is missing/i);
});

test("unexpected and duplicate distribution entries are rejected", () => {
  assert.throws(() => validateDistributionCompleteness(
    [],
    [{ path: "unexpected.md", classification: "OPTIONAL_PUBLIC_DOCUMENTATION" }],
    { distributableClassifications: ["OPTIONAL_PUBLIC_DOCUMENTATION"] }
  ), /unexpected manifest entry/i);
  assert.throws(() => validateDistributionCompleteness(
    [{ path: "same.md", classification: "OPTIONAL_PUBLIC_DOCUMENTATION" }],
    [
      { path: "same.md", classification: "OPTIONAL_PUBLIC_DOCUMENTATION" },
      { path: "same.md", classification: "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS" }
    ],
    { distributableClassifications: ["OPTIONAL_PUBLIC_DOCUMENTATION", "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS"] }
  ), /duplicate|overlapping/i);
});

test("repository paths reject absolute, drive-relative, traversal, and non-normalized forms", () => {
  for (const candidate of [
    "/outside/file",
    "C:\\outside\\file",
    "C:outside",
    "\\\\server\\share\\file",
    "../outside",
    "a/../outside",
    "a//b",
    "./a",
    "a\\b"
  ]) {
    assert.throws(() => normalizeRepositoryRelativePath(candidate), Error, candidate);
  }
  assert.throws(() => resolveRepositoryPath("C:\\repo", "..\\outside"), /path/i);
});

test("repository file inspection rejects symlink escapes", async (t) => {
  const root = await makeTempRoot(t);
  const outside = await makeTempRoot(t);
  await writeFile(path.join(outside, "approval.json"), "{}");
  const linkPath = path.join(root, "link");
  try {
    await import("node:fs/promises").then(({ symlink }) => symlink(outside, linkPath, "junction"));
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`Directory symlinks are unavailable: ${error.code}`);
      return;
    }
    throw error;
  }
  await assert.rejects(inspectRepositoryPath(root, "link/approval.json"), /symbolic link|outside/i);
});

test("discovery-root enumeration rejects unregistered and registered symlink directories without following them", async (t) => {
  const root = await makeTempRoot(t);
  const outside = await makeTempRoot(t);
  const inside = path.join(root, "inside-target");
  const registeredRoot = path.join(root, ".agents", "skills");
  const registeredTarget = path.join(root, "registered-target");
  await mkdir(inside);
  await mkdir(path.join(root, "discovery"));
  await mkdir(registeredRoot, { recursive: true });
  await mkdir(registeredTarget);
  await mkdir(outside, { recursive: true });
  await writeFile(path.join(inside, "SKILL.md"), "inside target\n");
  await writeFile(path.join(registeredTarget, "SKILL.md"), "registered target\n");
  try {
    await symlink(inside, path.join(root, "discovery", "internal-link"), "junction");
    await symlink(outside, path.join(root, "discovery", "external-link"), "junction");
    await symlink(registeredTarget, path.join(registeredRoot, "registered-skill"), "junction");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`Directory symlinks are unavailable: ${error.code}`);
      return;
    }
    throw error;
  }

  const rootEntries = await listRepositoryDirectoryEntries(root, "discovery");
  assert.deepEqual(rootEntries.map(({ name, type }) => ({ name, type }))
    .sort((left, right) => left.name.localeCompare(right.name)), [
    { name: "external-link", type: "symlink" },
    { name: "internal-link", type: "symlink" }
  ]);
  assert.ok(rootEntries.every(({ type }) => type === "symlink"));
  const registeredEntries = await listRepositoryDirectoryEntries(root, ".agents/skills");
  assert.equal(registeredEntries[0].type, "symlink");
  await assert.rejects(inspectRepositoryPath(root, ".agents/skills/registered-skill/SKILL.md"),
    /symbolic link|outside/i);
});

test("discovery roots distinguish ordinary files from valid skill directories", async (t) => {
  const root = await makeTempRoot(t);
  await mkdir(path.join(root, "host-skills", "valid-skill"), { recursive: true });
  await writeFile(path.join(root, "host-skills", "notes.txt"), "not a package\n");
  await writeFile(path.join(root, "host-skills", "valid-skill", "SKILL.md"), "valid skill\n");
  const entries = await listRepositoryDirectoryEntries(root, "host-skills");
  assert.deepEqual(entries.map(({ name, type }) => ({ name, type })), [
    { name: "notes.txt", type: "file" },
    { name: "valid-skill", type: "directory" }
  ]);
  assert.deepEqual(await listRepositoryDirectoryEntries(root, "host-skills/valid-skill"), [
    { name: "SKILL.md", relativePath: "host-skills/valid-skill/SKILL.md", type: "file" }
  ]);
});

test("valid Codex and Copilot approval coverage accepts exact canonical and mirror paths", () => {
  assert.doesNotThrow(() => assertValidApprovalRecordCoverage(
    [{ path: "approval.json", record: validApprovalRecord() }],
    [approved3d]
  ));
});

test("dual-host approval requires the exact Copilot mirror path", () => {
  const missingMirror = validApprovalRecord();
  delete missingMirror.skill.copilot_mirror_path;
  assert.match(validateApprovalRecord(missingMirror).join(" "), /exact Copilot mirror path/i);
  assert.throws(() => assertValidApprovalRecordCoverage(
    [{ path: "approval.json", record: missingMirror }],
    [approved3d]
  ), /Copilot mirror/i);

  const wrongMirror = validApprovalRecord();
  wrongMirror.skill.copilot_mirror_path = ".github/skills/another-skill/";
  assert.match(validateApprovalRecord(wrongMirror).join(" "), /exact Copilot mirror path/i);
});

test("approved Agent Skill registrations require the exact matching Copilot mirror set", () => {
  const manifest = {
    approved_agent_skills: [approved3d.canonical_skill_file],
    copilot_skill_mirrors: [".github/skills/interactive-3d-web-engineering/SKILL.md"]
  };
  assert.deepEqual(expectedApprovedSkillsFromManifest(manifest), [approved3d]);
  manifest.copilot_skill_mirrors = [".github/skills/another-skill/SKILL.md"];
  assert.throws(() => expectedApprovedSkillsFromManifest(manifest), /mirror paths/i);
});

test("working-tree fingerprint excludes only the generated inventory outputs", async (t) => {
  const root = await makeTempRoot(t);
  await writeFile(path.join(root, "source.mjs"), "stable\n");
  await writeFile(path.join(root, "RELEASE-INTEGRITY-MANIFEST.json"), "first\n");
  const first = await computeWorkingTreeFingerprint(root);
  await writeFile(path.join(root, "RELEASE-INTEGRITY-MANIFEST.json"), "second\n");
  const second = await computeWorkingTreeFingerprint(root);
  assert.equal(second, first);
});

test("locked dependency state is fingerprinted from installed package contents", async (t) => {
  const root = await makeTempRoot(t);
  const dependencyRoot = path.join(root, "node_modules", "demo-package");
  await mkdir(dependencyRoot, { recursive: true });
  await writeFile(path.join(root, "package-lock.json"), JSON.stringify({
    lockfileVersion: 3,
    packages: {
      "": {},
      "node_modules/demo-package": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/demo-package/-/demo-package-1.0.0.tgz",
        integrity: "sha512-fixture"
      }
    }
  }));
  await writeFile(path.join(dependencyRoot, "index.js"), "export const value = 1;\n");
  const before = await computeDependencyStateFingerprint(root);
  await writeFile(path.join(dependencyRoot, "index.js"), "export const value = 2;\n");
  const after = await computeDependencyStateFingerprint(root);
  assert.notEqual(after.fingerprint, before.fingerprint);
  assert.deepEqual(after.packages.map(({ name }) => name), ["demo-package"]);
});

test("workspace dependency links must resolve to their exact lockfile targets", async (t) => {
  const root = await makeTempRoot(t);
  const dependencyRoot = path.join(root, "node_modules", "demo-package");
  const workspaceRoot = path.join(root, "workspace");
  await mkdir(dependencyRoot, { recursive: true });
  await mkdir(path.join(root, "node_modules"), { recursive: true });
  await mkdir(workspaceRoot, { recursive: true });
  await writeFile(path.join(dependencyRoot, "index.js"), "export const value = 1;\n");
  await writeFile(path.join(workspaceRoot, "package.json"), "{\"name\":\"demo-workspace\"}\n");
  const lock = {
    lockfileVersion: 3,
    packages: {
      "": {},
      "node_modules/demo-package": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/demo-package/-/demo-package-1.0.0.tgz",
        integrity: "sha512-fixture"
      },
      "node_modules/demo-workspace": { resolved: "workspace", link: true }
    }
  };
  await writeFile(path.join(root, "package-lock.json"), JSON.stringify(lock));
  try {
    await symlink(workspaceRoot, path.join(root, "node_modules", "demo-workspace"), "junction");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`Workspace symlinks are unavailable: ${error.code}`);
      return;
    }
    throw error;
  }
  const state = await computeDependencyStateFingerprint(root);
  assert.deepEqual(state.workspace_links, [{ name: "demo-workspace", resolved: "workspace" }]);
  lock.packages["node_modules/demo-workspace"].resolved = "other-workspace";
  await mkdir(path.join(root, "other-workspace"));
  await writeFile(path.join(root, "package-lock.json"), JSON.stringify(lock));
  await assert.rejects(computeDependencyStateFingerprint(root), /link target does not match/i);

  const outsideRoot = await mkdtemp(path.join(os.tmpdir(), "release-workspace-outside-"));
  t.after(async () => rm(outsideRoot, { recursive: true, force: true }));
  const outsideWorkspace = path.join(outsideRoot, "workspace");
  await mkdir(outsideWorkspace);
  const externalLink = path.join(root, "external");
  const workspaceLink = path.join(root, "node_modules", "demo-workspace");
  try {
    await symlink(outsideRoot, externalLink, "junction");
    await rm(workspaceLink, { recursive: true, force: true });
    await symlink(outsideWorkspace, workspaceLink, "junction");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`Out-of-repository workspace symlinks are unavailable: ${error.code}`);
      return;
    }
    throw error;
  }
  lock.packages["node_modules/demo-workspace"].resolved = "external/workspace";
  await writeFile(path.join(root, "package-lock.json"), JSON.stringify(lock));
  await assert.rejects(computeDependencyStateFingerprint(root), /symbolic link/i);
});

test("validation runner parses complete test summaries and rejects absent totals", () => {
  assert.deepEqual(parseTestSummary(
    "# tests 4\n# pass 2\n# fail 1\n# skipped 1\n# cancelled 0\n# todo 0\n"
  ), {
    counts: { tests: 4, passed: 2, failed: 1, skipped: 1, cancelled: 0, todo: 0 },
    error: null
  });
  assert.match(parseTestSummary("test output without totals").error, /complete/i);
});
