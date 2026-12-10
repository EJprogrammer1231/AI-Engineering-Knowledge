import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { inventorySkills } from "../src/inventory.mjs";
import { createPackagingPreview, SAMPLE_SKILL_PATH } from "../src/preview.mjs";
import { generateCopilotPackage } from "../src/copilot-adapter.mjs";
import {
  computeSkillContentHash,
  repositoryRoot,
  resolveWithinRoot,
  validateSkillDirectory,
  validateSkillMetadata
} from "../src/skill-package.mjs";
import {
  preparePublishing,
  sha256Text,
  transitionLifecycle,
  validateApprovalRecord,
  validatePublishingAuthorization,
  validateReleaseManifest
} from "../src/governance.mjs";
import {
  canonicalJson,
  createApprovalRequest,
  governanceStorePath,
  listGovernanceRecords
} from "../src/governance-store.mjs";
import { DISTRIBUTION_MANIFEST_PATH } from "../src/release-evidence.mjs";

const fixtureDirectory = path.join(repositoryRoot, ...SAMPLE_SKILL_PATH.split("/"));
const pilotSkillId = "sample-skill";
const pilotDirectory = fixtureDirectory;
const metadataFile = "skill.json";
const cliPath = path.join(repositoryRoot, "skill-engine", "src", "cli.mjs");

async function makeTempRoot(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-engine-"));
  t.after(async () => rm(root, { recursive: true, force: true }));
  return root;
}

async function copySample(root, relativeDirectory = "sample") {
  const destination = path.join(root, ...relativeDirectory.split("/"));
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(fixtureDirectory, destination, { recursive: true });
  return destination;
}

async function makeManifestApprovedSkill(t) {
  const root = await makeTempRoot(t);
  await copySample(root, ".agents/skills/sample-skill");
  const recordPath = "06-audit/approval.json";
  await mkdir(path.join(root, "06-audit"), { recursive: true });
  await writeFile(path.join(root, "MANIFEST.json"), `${JSON.stringify({
    approved_codex_only_agent_skills: [".agents/skills/sample-skill/SKILL.md"],
    approved_agent_skills_records: [recordPath]
  }, null, 2)}\n`, "utf8");
  return { root, recordPath };
}

async function writeValidManifestApproval(root, recordPath) {
  await writeFile(path.join(root, ...recordPath.split("/")), `${JSON.stringify({
    status: "OWNER_APPROVAL_RESOLVED",
    approved_host_scope: "CODEX_COMPATIBLE_AGENTS_ONLY",
    skill: {
      name: "sample-skill",
      canonical_skill_file: ".agents/skills/sample-skill/SKILL.md",
      approval_status: "APPROVED",
      host_scope: "CODEX_COMPATIBLE_AGENTS_ONLY",
      provenance: "Temporary inventory test fixture.",
      license: "MIT"
    }
  }, null, 2)}\n`, "utf8");
}

async function readMetadata(directory) {
  return JSON.parse(await readFile(path.join(directory, metadataFile), "utf8"));
}

async function writeMetadata(directory, metadata) {
  await writeFile(path.join(directory, metadataFile), `${JSON.stringify(metadata, null, 2)}\n`, "utf8");
}

async function copyPilotLibrary(root) {
  const libraryRoot = path.join(root, "library", "skills");
  await mkdir(libraryRoot, { recursive: true });
  await cp(pilotDirectory, path.join(libraryRoot, pilotSkillId), { recursive: true });
  return libraryRoot;
}

async function copyPilotCanonicalSkill(root) {
  const libraryRoot = path.join(root, "skill-library", "skills");
  await mkdir(libraryRoot, { recursive: true });
  const destination = path.join(libraryRoot, pilotSkillId);
  await cp(pilotDirectory, destination, { recursive: true });
  const metadata = await readMetadata(destination);
  metadata.approval = {
    status: "approved",
    scope: "host-limited",
    approvedHosts: ["copilot"],
    record: "apr-pilot-test"
  };
  metadata.lifecycleStatus = "released";
  await writeMetadata(destination, metadata);
  return destination;
}

async function writeStoredEnvelope(root, type, record) {
  const directories = {
    request: "requests",
    approval: "approvals",
    release: "releases",
    event: "events"
  };
  const ids = {
    request: "requestId",
    approval: "approvalId",
    release: "releaseId",
    event: "eventId"
  };
  const directory = path.join(governanceStorePath(root), directories[type]);
  await mkdir(directory, { recursive: true });
  const payload = {
    storeVersion: "1.0.0",
    recordType: type,
    recordId: record[ids[type]],
    record
  };
  const envelope = {
    ...payload,
    recordSha256: createHash("sha256").update(canonicalJson(payload), "utf8").digest("hex")
  };
  const filePath = path.join(directory, `${record[ids[type]]}.json`);
  await writeFile(filePath, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");
  return filePath;
}

async function makeStoredGovernanceFixture(root) {
  const skillDirectory = await copyPilotCanonicalSkill(root);
  const metadata = await readMetadata(skillDirectory);
  const contentHash = await computeSkillContentHash(skillDirectory);
  const metadataBytes = await readFile(path.join(skillDirectory, metadataFile));
  const metadataHash = createHash("sha256").update(metadataBytes).digest("hex");
  const request = {
    schemaVersion: "1.0.0",
    requestId: "req-pilot-test",
    skillId: pilotSkillId,
    version: metadata.version,
    contentHash,
    metadataHash,
    requester: "test-requester",
    requestedScope: "host-limited",
    requestedTargetAgents: ["copilot"],
    riskClassification: "low",
    requestedAt: "2026-12-06T00:00:00Z",
    status: "pending",
    rationale: "Temporary fixture for read-only governance validation."
  };
  const approval = {
    schemaVersion: "2.0.0",
    approvalId: "apr-pilot-test",
    requestReference: request.requestId,
    skillId: pilotSkillId,
    version: metadata.version,
    content: { algorithm: "sha256", sha256: contentHash },
    metadataHash,
    approverIdentity: "test-claimed-owner",
    ownerAuthorizationRef: "test-only-reference",
    approvalTimestamp: "2026-12-06T00:00:00Z",
    approvedScope: "host-limited",
    approvedTargetAgents: ["copilot"],
    riskClassification: "low",
    status: "approved"
  };
  const release = {
    schemaVersion: "1.0.0",
    releaseId: "rel-pilot-test",
    skillId: pilotSkillId,
    version: metadata.version,
    canonicalSource: `skill-library/skills/${pilotSkillId}`,
    contentHash,
    metadataHash,
    approvalReference: approval.approvalId,
    approvedTargetAgents: ["copilot"],
    validationEvidence: ["fixture only; not a real release"],
    releaseTimestamp: "2026-12-06T00:00:00Z",
    lifecycleStatus: "released"
  };
  return { skillDirectory, metadata, metadataHash, contentHash, request, approval, release };
}

async function snapshotTree(root) {
  const entries = [];
  async function visit(directory, relative = "") {
    let names = [];
    try {
      names = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    names.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
    for (const entry of names) {
      const childRelative = relative ? `${relative}/${entry.name}` : entry.name;
      const childPath = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(childPath, childRelative);
      else if (entry.isFile()) {
        const content = await readFile(childPath);
        entries.push({ path: childRelative, bytes: content.toString("base64") });
      } else {
        entries.push({ path: childRelative, type: "non-regular" });
      }
    }
  }
  await visit(root);
  return entries;
}

test("valid fixture metadata, frontmatter, and package hash pass schema validation", async () => {
  const result = await validateSkillDirectory(fixtureDirectory);
  assert.equal(result.valid, true, JSON.stringify(result.errors));
  assert.equal(result.metadata.id, "sample-skill");
  assert.equal(result.metadata.content.sha256, await computeSkillContentHash(fixtureDirectory));
});

test("verified engineering workflow is promoted consistently to approved host discovery", async () => {
  const canonical = path.join(repositoryRoot, ".agents", "skills", "verified-engineering-workflow", "SKILL.md");
  const mirror = path.join(repositoryRoot, ".github", "skills", "verified-engineering-workflow", "SKILL.md");
  assert.deepEqual(await readFile(canonical), await readFile(mirror));

  const markdown = await readFile(canonical, "utf8");
  assert.match(markdown, /^license:\s*MIT\s*$/m);
  assert.match(markdown, /^  approval_status:\s*APPROVED\s*$/m);
  assert.match(markdown, /^  host_scope:\s*CODEX_AND_GITHUB_COPILOT\s*$/m);
  assert.match(markdown, /^  provenance:\s*\S.+$/m);

  const distribution = JSON.parse(await readFile(
    path.join(repositoryRoot, ...DISTRIBUTION_MANIFEST_PATH.split("/")),
    "utf8"
  ));
  assert.equal(
    distribution.files.some((file) =>
      file.path === ".agents/skills/verified-engineering-workflow/SKILL.md" &&
      file.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS"
    ),
    true
  );
  assert.equal(
    distribution.files.some((file) =>
      file.path === ".github/skills/verified-engineering-workflow/SKILL.md" &&
      file.classification === "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS"
    ),
    true
  );
});

test("approved skill is distributed from host paths while its preserved source remains excluded", async () => {
  const distribution = JSON.parse(await readFile(
    path.join(repositoryRoot, ...DISTRIBUTION_MANIFEST_PATH.split("/")),
    "utf8"
  ));
  const release = JSON.parse(await readFile(path.join(repositoryRoot, "RELEASE-INTEGRITY-MANIFEST.json"), "utf8"));
  const excludedPaths = [
    "skill-library/skills/read-only-change-review/SKILL.md",
    "skill-library/skills/read-only-change-review/skill.json"
  ];
  for (const excludedPath of excludedPaths) {
    const entry = distribution.files.find((file) => file.path === excludedPath);
    assert.equal(entry?.classification, "EXCLUDE_UNRELATED_OR_UNAPPROVED");
    assert.equal(release.files.some((file) => file.path === excludedPath), false);
  }
  for (const distributedPath of [
    ".agents/skills/read-only-change-review/SKILL.md",
    ".agents/skills/read-only-change-review/skill.json",
    ".github/skills/read-only-change-review/SKILL.md",
    ".github/skills/read-only-change-review/skill.json",
    ".agents/skills/codebase-map-architecture-review/SKILL.md",
    ".agents/skills/codebase-map-architecture-review/skill.json",
    ".github/skills/codebase-map-architecture-review/SKILL.md",
    ".github/skills/codebase-map-architecture-review/skill.json"
  ]) {
    const entry = distribution.files.find((file) => file.path === distributedPath);
    assert.equal(entry?.classification, "APPROVED_CODEX_AND_COPILOT_AGENT_SKILLS");
    assert.equal(release.files.some((file) => file.path === distributedPath), true);
  }
});

test("invalid metadata schema values are rejected", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  const metadata = await readMetadata(directory);
  metadata.schemaVersion = "2.0.0";
  await writeMetadata(directory, metadata);
  const result = await validateSkillDirectory(directory);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((entry) => entry.message.includes("$.schemaVersion")));
});

test("missing SKILL.md is reported", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  await rm(path.join(directory, "SKILL.md"));
  const result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.code === "MISSING_SKILL_MD"));
});

test("missing engine metadata is reported without repair", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  await rm(path.join(directory, metadataFile));
  const result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.code === "MISSING_ENGINE_METADATA"));
  assert.equal((await snapshotTree(root)).some((entry) => entry.path.endsWith(metadataFile)), false);
});

test("duplicate skill IDs are reported even when their definitions match", async (t) => {
  const root = await makeTempRoot(t);
  await copySample(root, ".agents/skills/sample-skill");
  await copySample(root, ".github/skills/sample-skill");
  const result = await inventorySkills(root);
  assert.equal(result.duplicateIds.length, 1);
  assert.equal(result.conflictingDefinitions.length, 0);
  assert.deepEqual(result.duplicateIds[0].definitions.map((entry) => entry.contentHash).slice(0, 1), [
    result.duplicateIds[0].definitions[1].contentHash
  ]);
});

test("invalid semantic versions are rejected", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  const metadata = await readMetadata(directory);
  metadata.version = "1.0";
  await writeMetadata(directory, metadata);
  const result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.message.includes("$.version")));
});

test("missing provenance is rejected", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  const metadata = await readMetadata(directory);
  delete metadata.provenance;
  await writeMetadata(directory, metadata);
  const result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.message.includes("$.provenance")));
});

test("invalid approval scope and an empty host-limited approval are rejected", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  const metadata = await readMetadata(directory);
  metadata.approval.scope = "copilot-only";
  await writeMetadata(directory, metadata);
  let result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.message.includes("$.approval.scope")));

  metadata.approval.scope = "host-limited";
  await writeMetadata(directory, metadata);
  result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.message.includes("host-limited approval")));
});

test("incorrect content hashes are rejected", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  const metadata = await readMetadata(directory);
  metadata.content.sha256 = "0".repeat(64);
  await writeMetadata(directory, metadata);
  const result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.code === "CONTENT_HASH_MISMATCH"));
});

test("unknown agent compatibility keys are rejected", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root);
  const metadata = await readMetadata(directory);
  metadata.compatibility.claude = { status: "declared", surfaces: [] };
  await writeMetadata(directory, metadata);
  const result = await validateSkillDirectory(directory);
  assert.ok(result.errors.some((entry) => entry.message.includes("$.compatibility.claude")));
});

test("host-root-conflict different definitions at overlapping host roots are reported as conflicts", async (t) => {
  const root = await makeTempRoot(t);
  const first = await copySample(root, ".agents/skills/sample-skill");
  const second = await copySample(root, ".github/skills/sample-skill");
  await writeFile(path.join(second, "SKILL.md"), `${await readFile(path.join(second, "SKILL.md"), "utf8")}\nAdditional conflicting definition.\n`);
  const result = await inventorySkills(root);
  assert.equal(result.duplicateIds.length, 1);
  assert.equal(result.conflictingDefinitions.length, 1);
  assert.ok(result.potentialHostDiscoveryConflicts.length >= 1);
  assert.notEqual(await computeSkillContentHash(first), await computeSkillContentHash(second));
});

test("approval-record-inventory fails closed when a manifest approval record is missing or invalid", async (t) => {
  for (const mode of ["missing", "malformed-json", "malformed-record", "malformed-member", "nonregular"]) {
    await t.test(mode, async (subtest) => {
      const { root, recordPath } = await makeManifestApprovedSkill(subtest);
      const recordFile = path.join(root, ...recordPath.split("/"));
      if (mode === "malformed-json") await writeFile(recordFile, "{ invalid JSON", "utf8");
      if (mode === "malformed-record") await writeFile(recordFile, "{}\n", "utf8");
      if (mode === "malformed-member") {
        await writeFile(recordFile, `${JSON.stringify({
          status: "OWNER_APPROVAL_RESOLVED",
          approved_host_scope: "CODEX_COMPATIBLE_AGENTS_ONLY",
          skills: [null]
        }, null, 2)}\n`, "utf8");
      }
      if (mode === "nonregular") await mkdir(recordFile);

      const result = await inventorySkills(root);
      const skill = result.skills.find((entry) => entry.skillFile === ".agents/skills/sample-skill/SKILL.md");
      assert.ok(skill);
      assert.equal(skill.approval.status, "UNKNOWN");
      assert.equal(skill.approval.scope, "UNKNOWN");
      assert.equal(skill.requiresOwnerReview, true);
      assert.ok(skill.issues.some((entry) => entry.code === "APPROVAL_RECORD_INVALID"));
      assert.equal(result.manifestErrors.length, 1);
    });
  }
});

test("approval-record-inventory uses a valid matching record for a manifest-registered skill", async (t) => {
  const { root, recordPath } = await makeManifestApprovedSkill(t);
  await writeValidManifestApproval(root, recordPath);

  const result = await inventorySkills(root);
  const skill = result.skills.find((entry) => entry.skillFile === ".agents/skills/sample-skill/SKILL.md");
  assert.ok(skill);
  assert.equal(skill.approval.status, "APPROVED");
  assert.equal(skill.approval.scope, "CODEX_COMPATIBLE_AGENTS_ONLY");
  assert.deepEqual(skill.approval.approvedHosts, ["codex"]);
  assert.equal(skill.approval.record, recordPath);
  assert.deepEqual(result.manifestErrors, []);
});

test("approval-record-inventory rejects unresolved top-level statuses despite nested approval", async (t) => {
  const invalidStatuses = [
    { label: "PROPOSED", value: "PROPOSED" },
    { label: "REVOKED", value: "REVOKED" },
    { label: "missing", value: null },
    { label: "unsupported", value: "APPROVED" }
  ];

  for (const invalidStatus of invalidStatuses) {
    await t.test(invalidStatus.label, async (subtest) => {
      const { root, recordPath } = await makeManifestApprovedSkill(subtest);
      await writeValidManifestApproval(root, recordPath);
      const recordFile = path.join(root, ...recordPath.split("/"));
      const record = JSON.parse(await readFile(recordFile, "utf8"));
      if (invalidStatus.value === null) delete record.status;
      else record.status = invalidStatus.value;
      await writeFile(recordFile, `${JSON.stringify(record, null, 2)}\n`, "utf8");

      const result = await inventorySkills(root);
      const skill = result.skills.find((entry) => entry.skillFile === ".agents/skills/sample-skill/SKILL.md");
      assert.ok(skill);
      assert.equal(skill.approval.status, "UNKNOWN");
      assert.equal(skill.approval.scope, "UNKNOWN");
      assert.deepEqual(skill.approval.approvedHosts, []);
      assert.ok(skill.requiresOwnerReview);
      assert.ok(skill.issues.some((entry) => entry.code === "APPROVAL_RECORD_INVALID"));
      assert.match(result.manifestErrors[0], /OWNER_APPROVAL_RESOLVED/);
      assert.equal(result.manifestErrors.length, 1);
    });
  }
});

test("approval-record-inventory errors override metadata approval on unregistered discovery paths", async (t) => {
  for (const includeSkillFile of [true, false]) {
    await t.test(includeSkillFile ? "skill file present" : "skill file missing", async (subtest) => {
      const root = await makeTempRoot(subtest);
      const directory = await copySample(root, ".agents/skills/sample-skill");
      const recordPath = "06-audit/approval.json";
      await mkdir(path.join(root, "06-audit"), { recursive: true });
      await writeFile(path.join(root, "MANIFEST.json"), `${JSON.stringify({
        approved_agent_skills_records: [recordPath]
      }, null, 2)}\n`, "utf8");

      const metadata = await readMetadata(directory);
      metadata.approval = {
        status: "approved",
        scope: "host-limited",
        approvedHosts: ["codex"],
        record: recordPath
      };
      await writeMetadata(directory, metadata);
      await writeFile(path.join(root, ...recordPath.split("/")), `${JSON.stringify({
        status: "PROPOSED",
        approved_host_scope: "CODEX_COMPATIBLE_AGENTS_ONLY",
        skill: {
          name: "sample-skill",
          canonical_skill_file: ".agents/skills/sample-skill/SKILL.md",
          approval_status: "APPROVED",
          host_scope: "CODEX_COMPATIBLE_AGENTS_ONLY"
        }
      }, null, 2)}\n`, "utf8");
      if (!includeSkillFile) await rm(path.join(directory, "SKILL.md"));

      const result = await inventorySkills(root);
      const skill = result.skills.find((entry) => entry.directory === ".agents/skills/sample-skill");
      assert.ok(skill);
      assert.equal(skill.approval.status, "UNKNOWN");
      assert.ok(skill.issues.some((entry) => entry.code === "APPROVAL_RECORD_INVALID"));
      assert.match(result.manifestErrors[0], /OWNER_APPROVAL_RESOLVED/);
      assert.equal(result.manifestErrors.length, 1);
    });
  }
});

test("approval-record-permission-test fails closed when the filesystem denies record reads", async (t) => {
  const { root, recordPath } = await makeManifestApprovedSkill(t);
  const recordFile = path.join(root, ...recordPath.split("/"));
  await writeValidManifestApproval(root, recordPath);
  try {
    await chmod(recordFile, 0);
  } catch (error) {
    if (["EACCES", "EPERM"].includes(error.code)) {
      t.skip(`Permission changes are unavailable: ${error.code}`);
      return;
    }
    throw error;
  }

  try {
    await readFile(recordFile, "utf8");
  } catch (error) {
    if (!["EACCES", "EPERM"].includes(error.code)) throw error;
    const result = await inventorySkills(root);
    const skill = result.skills.find((entry) => entry.skillFile === ".agents/skills/sample-skill/SKILL.md");
    assert.equal(skill.approval.status, "UNKNOWN");
    assert.ok(skill.issues.some((entry) => entry.code === "APPROVAL_RECORD_INVALID"));
    assert.equal(result.manifestErrors.length, 1);
    return;
  }
  t.skip("The current account can still read a mode-000 file on this filesystem.");
});

test("path traversal, drive paths, and UNC paths are rejected", async (t) => {
  const root = await makeTempRoot(t);
  for (const candidate of ["../escape", "..\\escape", "C:\\outside\\skill", "\\\\server\\share\\skill", "/outside/skill"]) {
    assert.throws(() => resolveWithinRoot(root, candidate), Error, candidate);
  }
  assert.equal(
    resolveWithinRoot(root, ".agents\\skills\\sample").toLowerCase(),
    path.join(root, ".agents", "skills", "sample").toLowerCase()
  );
});

test("missing SKILL.md in a documented discovery directory is inventoried", async (t) => {
  const root = await makeTempRoot(t);
  await mkdir(path.join(root, ".github", "skills", "empty-skill"), { recursive: true });
  const result = await inventorySkills(root);
  assert.equal(result.skillCount, 1);
  assert.ok(result.skills[0].issues.some((entry) => entry.code === "MISSING_SKILL_MD"));
});

test("metadata is still inventoried and validated when SKILL.md is missing", async (t) => {
  const root = await makeTempRoot(t);
  const directory = await copySample(root, ".github/skills/sample-skill");
  await rm(path.join(directory, "SKILL.md"));

  const result = await inventorySkills(root);
  assert.equal(result.skills[0].metadata.present, true);
  assert.equal(result.skills[0].metadata.valid, true);
  assert.equal(result.skills[0].metadata.contentHashVerified, false);
  assert.equal(result.skills[0].provenance.valid, true);
  assert.ok(result.skills[0].issues.some((entry) => entry.code === "MISSING_SKILL_MD"));
});

test("preview preserves an existing user-owned target and does not write", async (t) => {
  const root = await makeTempRoot(t);
  await copySample(root, SAMPLE_SKILL_PATH);
  const userTarget = path.join(root, ".github", "skills", "sample-skill");
  await mkdir(userTarget, { recursive: true });
  await writeFile(path.join(userTarget, "SKILL.md"), "# User-owned skill\n", "utf8");
  const before = await snapshotTree(root);

  const preview = await createPackagingPreview(root);

  const after = await snapshotTree(root);
  assert.deepEqual(after, before);
  assert.equal(preview.installsFiles, false);
  assert.equal(preview.targets[0].existingTarget.status, "present-unmanaged");
  assert.equal(preview.targets[0].existingTarget.action, "preserve-and-require-review");
});

test("Copilot packaging preserves canonical bytes, metadata, hash, and version", async (t) => {
  const root = await makeTempRoot(t);
  const libraryRoot = await copyPilotLibrary(root);
  const workspaceRoot = path.join(root, "workspace");
  await mkdir(workspaceRoot);
  const sourceDirectory = path.join(libraryRoot, pilotSkillId);
  const sourceBefore = await snapshotTree(sourceDirectory);

  const result = await generateCopilotPackage({
    skillId: pilotSkillId,
    libraryRoot,
    workspaceRoot
  });
  const targetDirectory = path.join(workspaceRoot, ".github", "skills", pilotSkillId);
  const marker = JSON.parse(await readFile(path.join(targetDirectory, ".skill-engine-managed.json"), "utf8"));

  assert.equal(result.action, "created");
  assert.equal(result.changed, true);
  assert.equal(result.sourceVersion, "0.1.0");
  assert.equal(result.target, `.github/skills/${pilotSkillId}`);
  assert.equal(marker.managedBy, "ai-skills-skill-engine");
  assert.equal(marker.sourceId, pilotSkillId);
  assert.equal(marker.sourceVersion, "0.1.0");
  assert.equal(marker.sourceContentHash, await computeSkillContentHash(sourceDirectory));
  assert.equal(await computeSkillContentHash(targetDirectory), await computeSkillContentHash(sourceDirectory));
  assert.deepEqual(
    await readFile(path.join(targetDirectory, "SKILL.md")),
    await readFile(path.join(sourceDirectory, "SKILL.md"))
  );
  assert.deepEqual(await snapshotTree(sourceDirectory), sourceBefore);
});

test("Copilot generation is idempotent and updates only a verified managed output", async (t) => {
  const root = await makeTempRoot(t);
  const libraryRoot = await copyPilotLibrary(root);
  const workspaceRoot = path.join(root, "workspace");
  await mkdir(workspaceRoot);

  await generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot });
  const targetDirectory = path.join(workspaceRoot, ".github", "skills", pilotSkillId);
  const beforeRepeat = await snapshotTree(targetDirectory);
  const repeated = await generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot });
  assert.equal(repeated.action, "already-current");
  assert.equal(repeated.changed, false);
  assert.deepEqual(await snapshotTree(targetDirectory), beforeRepeat);

  const sourceDirectory = path.join(libraryRoot, pilotSkillId);
  const metadata = await readMetadata(sourceDirectory);
  metadata.version = "0.2.0";
  await writeMetadata(sourceDirectory, metadata);
  const updated = await generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot });
  const marker = JSON.parse(await readFile(path.join(targetDirectory, ".skill-engine-managed.json"), "utf8"));
  assert.equal(updated.action, "updated");
  assert.equal(marker.sourceVersion, "0.2.0");
  assert.equal(marker.sourceContentHash, await computeSkillContentHash(sourceDirectory));
  assert.equal(await computeSkillContentHash(targetDirectory), await computeSkillContentHash(sourceDirectory));
});

test("Copilot packaging preserves user-owned destinations and rejects duplicate discovery copies", async (t) => {
  const root = await makeTempRoot(t);
  const libraryRoot = await copyPilotLibrary(root);
  const workspaceRoot = path.join(root, "workspace");
  const userTarget = path.join(workspaceRoot, ".github", "skills", pilotSkillId);
  await mkdir(userTarget, { recursive: true });
  await writeFile(path.join(userTarget, "SKILL.md"), "# User-owned skill\n", "utf8");
  const before = await snapshotTree(workspaceRoot);

  await assert.rejects(
    generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot }),
    /unmanaged Copilot skill/
  );
  assert.deepEqual(await snapshotTree(workspaceRoot), before);

  const duplicateWorkspace = path.join(root, "duplicate-workspace");
  await mkdir(path.join(duplicateWorkspace, ".agents", "skills", pilotSkillId), { recursive: true });
  await writeFile(
    path.join(duplicateWorkspace, ".agents", "skills", pilotSkillId, "SKILL.md"),
    "# Existing host-discovery copy\n",
    "utf8"
  );
  const duplicateBefore = await snapshotTree(duplicateWorkspace);
  await assert.rejects(
    generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot: duplicateWorkspace }),
    /potentially duplicated host-discovery copy/
  );
  assert.deepEqual(await snapshotTree(duplicateWorkspace), duplicateBefore);
});

test("Copilot packaging refuses corrupted managed content and unsafe skill IDs without changing it", async (t) => {
  const root = await makeTempRoot(t);
  const libraryRoot = await copyPilotLibrary(root);
  const workspaceRoot = path.join(root, "workspace");
  await mkdir(workspaceRoot);
  await generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot });
  const targetDirectory = path.join(workspaceRoot, ".github", "skills", pilotSkillId);
  await writeFile(path.join(targetDirectory, "SKILL.md"), "# Externally changed\n", "utf8");
  const corruptedBefore = await snapshotTree(targetDirectory);

  await assert.rejects(
    generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot }),
    /content changed outside the engine/
  );
  await assert.rejects(
    generateCopilotPackage({ skillId: "..\\escape", libraryRoot, workspaceRoot }),
    /valid canonical skill ID/
  );
  assert.deepEqual(await snapshotTree(targetDirectory), corruptedBefore);
});

test("Copilot packaging rejects unapproved host scope and unsafe destination paths", async (t) => {
  const root = await makeTempRoot(t);
  const libraryRoot = await copyPilotLibrary(root);
  const sourceDirectory = path.join(libraryRoot, pilotSkillId);
  const workspaceRoot = path.join(root, "workspace");
  await mkdir(workspaceRoot);

  const metadata = await readMetadata(sourceDirectory);
  metadata.approval = {
    status: "approved",
    scope: "host-limited",
    approvedHosts: ["copilot"],
    record: "test-only record"
  };
  await writeMetadata(sourceDirectory, metadata);
  await assert.rejects(
    generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot }),
    /low-risk, unapproved proposed skills/
  );
  assert.deepEqual(await snapshotTree(workspaceRoot), []);

  const blockedWorkspace = path.join(root, "blocked-workspace");
  await mkdir(blockedWorkspace);
  await writeFile(path.join(blockedWorkspace, ".github"), "user-owned blocking file", "utf8");
  const blockedBefore = await snapshotTree(blockedWorkspace);
  metadata.approval = {
    status: "proposed",
    scope: "none",
    approvedHosts: []
  };
  await writeMetadata(sourceDirectory, metadata);
  await assert.rejects(
    generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot: blockedWorkspace }),
    /blocks the Copilot output path/
  );
  await assert.rejects(
    generateCopilotPackage({ skillId: pilotSkillId, libraryRoot, workspaceRoot: "relative-workspace" }),
    /absolute isolated workspace root/
  );
  assert.deepEqual(await snapshotTree(blockedWorkspace), blockedBefore);
});

test("inventory and preview are read-only and inventory output is reproducible", async (t) => {
  const root = await makeTempRoot(t);
  await copySample(root, SAMPLE_SKILL_PATH);
  await copySample(root, ".agents/skills/sample-skill");
  const before = await snapshotTree(root);

  const first = await inventorySkills(root);
  const second = await inventorySkills(root);
  const preview = await createPackagingPreview(root);

  assert.deepEqual(first, second);
  assert.deepEqual(await snapshotTree(root), before);
  assert.equal(preview.targets.every((target) => target.hashMatchesCanonical), true);
});

test("packaging preview describes Copilot and Codex outputs without transformations", async () => {
  const preview = await createPackagingPreview();
  assert.equal(preview.mode, "preview-only");
  assert.equal(preview.installsFiles, false);
  assert.equal(preview.targets[0].path, ".github/skills/sample-skill");
  assert.equal(preview.targets[1].path, ".agents/skills/sample-skill");
  assert.deepEqual(preview.targets[0].requiredHostMetadata, []);
  assert.deepEqual(preview.targets[1].requiredHostMetadata, []);
  assert.equal(preview.targets[1].optionalHostMetadata[0].path, "agents/openai.yaml");
  assert.equal(preview.targets.every((target) => target.transformation === "none"), true);
  assert.equal(preview.targets.every((target) => target.hashMatchesCanonical), true);
  assert.equal(preview.approvalStatus, "proposed");
});

test("repository inventory recognizes all approved Codex and Copilot skills", async () => {
  const result = await inventorySkills(repositoryRoot);
  const manifest = JSON.parse(await readFile(path.join(repositoryRoot, "MANIFEST.json"), "utf8"));
  const hostSkillFiles = new Set([
    ...manifest.agent_skills,
    ...manifest.approved_agent_skills,
    ...manifest.copilot_skill_mirrors
  ]);
  const hostSkills = result.skills.filter((skill) => hostSkillFiles.has(skill.skillFile));
  const newSkillEntries = hostSkills.filter((skill) => skill.id === "read-only-change-review");
  const architectureReviewEntries = hostSkills.filter((skill) => skill.id === "codebase-map-architecture-review");
  const interactive3dEntries = hostSkills.filter((skill) => skill.id === "interactive-3d-web-engineering");
  assert.equal(hostSkills.length, hostSkillFiles.size);
  assert.deepEqual(hostSkills.map((skill) => skill.skillFile).sort(), [...hostSkillFiles].sort());
  assert.equal(newSkillEntries.length, 2);
  assert.deepEqual(newSkillEntries.map((skill) => skill.directory).sort(), [
    ".agents/skills/read-only-change-review",
    ".github/skills/read-only-change-review"
  ]);
  for (const skill of newSkillEntries) {
    assert.equal(skill.metadata.valid, true);
    assert.equal(skill.approval.status, "APPROVED");
    assert.deepEqual(skill.approval.approvedHosts, ["codex", "copilot"]);
  }
  assert.equal(newSkillEntries[0].contentHash, newSkillEntries[1].contentHash);
  assert.equal(architectureReviewEntries.length, 2);
  assert.deepEqual(architectureReviewEntries.map((skill) => skill.directory).sort(), [
    ".agents/skills/codebase-map-architecture-review",
    ".github/skills/codebase-map-architecture-review"
  ]);
  for (const skill of architectureReviewEntries) {
    assert.equal(skill.metadata.valid, true);
    assert.equal(skill.approval.status, "APPROVED");
    assert.deepEqual(skill.approval.approvedHosts, ["codex", "copilot"]);
    assert.equal(skill.requiresOwnerReview, false);
  }
  assert.equal(architectureReviewEntries[0].contentHash, architectureReviewEntries[1].contentHash);
  assert.equal(interactive3dEntries.length, 2);
  assert.deepEqual(interactive3dEntries.map((skill) => skill.directory).sort(), [
    ".agents/skills/interactive-3d-web-engineering",
    ".github/skills/interactive-3d-web-engineering"
  ]);
  const registeredApprovals = await Promise.all(manifest.approved_agent_skills_records.map(async (recordPath) => ({
    path: recordPath,
    record: JSON.parse(await readFile(path.join(repositoryRoot, recordPath), "utf8"))
  })));
  const interactive3dApproval = registeredApprovals.find((entry) =>
    entry.record.skill?.name === "interactive-3d-web-engineering"
  );
  assert.ok(interactive3dApproval);
  for (const skill of interactive3dEntries) {
    assert.equal(skill.approval.status, "APPROVED");
    assert.equal(skill.approval.scope, "CODEX_AND_GITHUB_COPILOT");
    assert.deepEqual(skill.approval.approvedHosts, ["codex", "copilot"]);
    assert.equal(skill.approval.record, interactive3dApproval.path);
  }
  assert.equal(interactive3dEntries[0].contentHash, interactive3dEntries[1].contentHash);
  const approvedSkills = result.skills.filter((skill) => skill.approval.scope === "CODEX_AND_GITHUB_COPILOT");
  assert.equal(approvedSkills.length, 18);
  for (const skill of approvedSkills) {
    assert.deepEqual(skill.approval.approvedHosts, ["codex", "copilot"]);
    assert.equal(skill.issues.some((entry) => entry.code === "APPROVAL_DISCOVERY_SCOPE_OVERLAP"), false);
  }
});

test("repository inventory isolates a proposed source fixture from approved host packages", async (t) => {
  const root = await makeTempRoot(t);
  const canonicalDirectory = ".agents/skills/read-only-change-review";
  const copilotDirectory = ".github/skills/read-only-change-review";
  const preservedSkillFile = "skill-library/skills/read-only-change-review/SKILL.md";
  const preservedMetadataFile = "skill-library/skills/read-only-change-review/skill.json";
  const approvalPath = "06-audit/APPROVED-AGENT-SKILLS-20261208.json";
  const rootManifest = {
    agent_skills: [],
    approved_agent_skills: [`${canonicalDirectory}/SKILL.md`],
    copilot_skill_mirrors: [`${copilotDirectory}/SKILL.md`],
    approved_agent_skills_records: [approvalPath],
    public_distribution_manifest: DISTRIBUTION_MANIFEST_PATH,
    integrity_manifest: "RELEASE-INTEGRITY-MANIFEST.json"
  };

  for (const directory of [canonicalDirectory, copilotDirectory]) {
    await mkdir(path.dirname(path.join(root, ...directory.split("/"))), { recursive: true });
    await cp(
      path.join(repositoryRoot, ...directory.split("/")),
      path.join(root, ...directory.split("/")),
      { recursive: true }
    );
  }
  await mkdir(path.join(root, "06-audit"), { recursive: true });
  await cp(
    path.join(repositoryRoot, ...approvalPath.split("/")),
    path.join(root, ...approvalPath.split("/"))
  );
  await writeFile(path.join(root, "MANIFEST.json"), `${JSON.stringify(rootManifest, null, 2)}\n`);
  for (const relativePath of [DISTRIBUTION_MANIFEST_PATH, rootManifest.integrity_manifest]) {
    await mkdir(path.dirname(path.join(root, ...relativePath.split("/"))), { recursive: true });
    await cp(
      path.join(repositoryRoot, ...relativePath.split("/")),
      path.join(root, ...relativePath.split("/"))
    );
  }

  const preservedDirectory = path.posix.dirname(preservedSkillFile);
  const preservedSourceDirectory = await copySample(root, preservedDirectory);
  const preservedMarkdownPath = path.join(preservedSourceDirectory, "SKILL.md");
  const preservedMarkdown = await readFile(preservedMarkdownPath, "utf8");
  await writeFile(
    preservedMarkdownPath,
    preservedMarkdown.replace("name: sample-skill", "name: read-only-change-review")
  );
  const preservedMetadata = await readMetadata(preservedSourceDirectory);
  preservedMetadata.id = "read-only-change-review";
  preservedMetadata.approval = { status: "proposed", scope: "none", approvedHosts: [] };
  preservedMetadata.lifecycleStatus = "proposed";
  preservedMetadata.provenance.record = "proposed and test-only fixture";
  preservedMetadata.content.sha256 = "0".repeat(64);
  await writeMetadata(preservedSourceDirectory, preservedMetadata);

  const fixtureDistributionPath = path.join(root, ...DISTRIBUTION_MANIFEST_PATH.split("/"));
  const fixtureDistribution = JSON.parse(await readFile(fixtureDistributionPath, "utf8"));
  for (const sourcePath of [preservedSkillFile, preservedMetadataFile]) {
    fixtureDistribution.files.push({
      path: sourcePath,
      classification: "EXCLUDE_UNRELATED_OR_UNAPPROVED",
      rationale: "Proposed source fixture retained for inventory behavior coverage.",
      integrity_mode: "text-lf",
      size_bytes: null,
      sha256: null
    });
    fixtureDistribution.classification_counts.EXCLUDE_UNRELATED_OR_UNAPPROVED += 1;
  }
  fixtureDistribution.files.sort((left, right) => left.path.localeCompare(right.path));
  fixtureDistribution.file_count = fixtureDistribution.files.length;
  await writeFile(fixtureDistributionPath, `${JSON.stringify(fixtureDistribution, null, 2)}\n`);

  const result = await inventorySkills(root);
  const hostSkillFiles = new Set([
    ...rootManifest.approved_agent_skills,
    ...rootManifest.copilot_skill_mirrors
  ]);
  const hostSkills = result.skills.filter((skill) => hostSkillFiles.has(skill.skillFile));
  const newSkillEntries = hostSkills.filter((skill) => skill.id === "read-only-change-review");
  const preservedSource = result.skills.find((skill) => skill.skillFile === preservedSkillFile);
  assert.equal(hostSkills.length, 2);
  assert.equal(newSkillEntries.length, 2);
  assert.ok(preservedSource);
  assert.equal(hostSkillFiles.has(preservedSkillFile), false);
  assert.equal(preservedSource.approval.status, "proposed");
  assert.equal(preservedSource.approval.scope, "none");
  assert.deepEqual(preservedSource.approval.approvedHosts, []);
  assert.deepEqual(preservedSource.compatibility.discoveryRoots, []);
  assert.deepEqual(preservedSource.compatibility.potentiallyDiscoverableBy, []);
  assert.equal(preservedSource.requiresOwnerReview, true);
  assert.ok(preservedSource.provenance.value.record.includes("proposed and test-only"));
  assert.ok(preservedSource.metadata.errors.some((entry) => entry.code === "CONTENT_HASH_MISMATCH"));

  assert.equal(preservedMetadata.approval.status, "proposed");
  assert.equal(preservedMetadata.approval.scope, "none");
  assert.deepEqual(preservedMetadata.approval.approvedHosts, []);
  assert.equal(preservedMetadata.lifecycleStatus, "proposed");
  assert.ok(preservedMetadata.provenance.record.includes("proposed and test-only"));

  const distribution = JSON.parse(await readFile(
    path.join(root, ...rootManifest.public_distribution_manifest.split("/")),
    "utf8"
  ));
  const releaseIntegrity = JSON.parse(await readFile(
    path.join(root, ...rootManifest.integrity_manifest.split("/")),
    "utf8"
  ));
  for (const sourcePath of [preservedSkillFile, preservedMetadataFile]) {
    const entry = distribution.files.find((file) => file.path === sourcePath);
    assert.ok(entry);
    assert.equal(entry.classification, "EXCLUDE_UNRELATED_OR_UNAPPROVED");
    assert.equal(releaseIntegrity.files.some((file) => file.path === sourcePath), false);
  }

  const readOnlyConflict = result.conflictingDefinitions.find((entry) => entry.id === "read-only-change-review");
  assert.ok(readOnlyConflict);
  const readOnlyDefinitions = new Map(readOnlyConflict.definitions.map((entry) => [entry.directory, entry.contentHash]));
  assert.equal(readOnlyDefinitions.get(".agents/skills/read-only-change-review"), newSkillEntries[0].contentHash);
  assert.equal(readOnlyDefinitions.get(".github/skills/read-only-change-review"), newSkillEntries[1].contentHash);
  assert.notEqual(readOnlyDefinitions.get(preservedSource.directory), newSkillEntries[0].contentHash);
  assert.deepEqual(result.duplicateIds.map((entry) => entry.id), ["read-only-change-review"]);
  assert.deepEqual(result.conflictingDefinitions.map((entry) => entry.id), ["read-only-change-review"]);
  assert.deepEqual(result.potentialHostDiscoveryConflicts, []);

  await rm(preservedMarkdownPath);
  const withoutSource = await inventorySkills(root);
  assert.equal(withoutSource.skills.some((skill) => skill.skillFile === preservedSkillFile), false);
});

test("pending approval requests persist, round-trip, and cannot overwrite historical IDs", async (t) => {
  const root = await makeTempRoot(t);
  const request = {
    schemaVersion: "1.0.0",
    requestId: "req-sample-skill-v1",
    skillId: "sample-skill",
    version: "0.1.0",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    requester: "local-user-claim",
    requestedScope: "host-limited",
    requestedTargetAgents: ["copilot"],
    riskClassification: "low",
    requestedAt: "2026-12-06T00:00:00Z",
    status: "pending",
    rationale: "Fixture only; requesting review does not grant approval."
  };
  const first = await createApprovalRequest({ root, request });
  assert.equal(first.id, request.requestId);
  assert.equal(first.recordSha256.length, 64);
  assert.deepEqual((await listGovernanceRecords({ root, type: "request" }))[0].record, request);

  const requestFile = first.path;
  const before = await readFile(path.join(root, ...requestFile.split("/")));
  await assert.rejects(createApprovalRequest({ root, request }), /Duplicate approval request ID/);
  assert.deepEqual(await readFile(path.join(root, ...requestFile.split("/"))), before);
});

test("concurrent approval request creation is exclusive and leaves one immutable record", async (t) => {
  const root = await makeTempRoot(t);
  const request = {
    schemaVersion: "1.0.0",
    requestId: "req-concurrent",
    skillId: "sample-skill",
    version: "1.0.0",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    requester: "local-user-claim",
    requestedScope: "none",
    requestedTargetAgents: [],
    riskClassification: "low",
    requestedAt: "2026-12-06T00:00:00Z",
    status: "pending"
  };
  const outcomes = await Promise.allSettled([
    createApprovalRequest({ root, request }),
    createApprovalRequest({ root, request })
  ]);
  assert.equal(outcomes.filter((entry) => entry.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter((entry) => entry.status === "rejected").length, 1);
  assert.equal((await listGovernanceRecords({ root, type: "request" })).length, 1);
});

test("read-only governance review treats an absent store as empty and does not create it", async (t) => {
  const root = await makeTempRoot(t);
  const store = governanceStorePath(root);
  const before = await snapshotTree(root);
  const review = spawnSync(process.execPath, [cliPath, "skills", "review", "--root", root], { encoding: "utf8" });
  assert.equal(review.status, 0, review.stderr);
  assert.equal(JSON.parse(review.stdout).counts.requests, 0);
  assert.equal(JSON.parse(review.stdout).ownerAuthorization, "not-configured");
  assert.deepEqual(await snapshotTree(root), before);
  await assert.rejects(readFile(store), { code: "ENOENT" });
});

test("governance store fails closed on tampering, malformed JSON, and unsafe entries", async (t) => {
  const root = await makeTempRoot(t);
  const request = {
    schemaVersion: "1.0.0",
    requestId: "req-tamper",
    skillId: "sample-skill",
    version: "1.0.0",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    requester: "local-user-claim",
    requestedScope: "none",
    requestedTargetAgents: [],
    riskClassification: "low",
    requestedAt: "2026-12-06T00:00:00Z",
    status: "pending"
  };
  const created = await createApprovalRequest({ root, request });
  const file = path.join(root, ...created.path.split("/"));
  const originalEnvelope = JSON.parse(await readFile(file, "utf8"));
  const envelope = structuredClone(originalEnvelope);
  envelope.record.requester = "tampered";
  await writeFile(file, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");
  await assert.rejects(listGovernanceRecords({ root }), /integrity check failed/);

  await writeFile(file, "{ not json", "utf8");
  await assert.rejects(listGovernanceRecords({ root }), /Corrupted governance JSON/);

  await writeFile(file, `${JSON.stringify(originalEnvelope, null, 2)}\n`, "utf8");
  await writeFile(path.join(governanceStorePath(root), "requests", "unexpected.txt"), "not a record", "utf8");
  await assert.rejects(listGovernanceRecords({ root }), /Unexpected item/);
});

test("tampered persisted approval decisions are rejected during review", async (t) => {
  const root = await makeTempRoot(t);
  const fixture = await makeStoredGovernanceFixture(root);
  const approvalPath = await writeStoredEnvelope(root, "approval", fixture.approval);
  const envelope = JSON.parse(await readFile(approvalPath, "utf8"));
  envelope.record.approverIdentity = "forged-owner";
  await writeFile(approvalPath, `${JSON.stringify(envelope, null, 2)}\n`, "utf8");

  const review = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "list", "--root", root
  ], { encoding: "utf8" });
  assert.equal(review.status, 2);
  assert.match(review.stderr, /integrity check failed/);
});

test("governance request creation fails without replacing a blocking user-owned path", async (t) => {
  const root = await makeTempRoot(t);
  await writeFile(path.join(root, "skill-engine"), "user-owned blocker", "utf8");
  const before = await snapshotTree(root);
  const request = {
    schemaVersion: "1.0.0",
    requestId: "req-failed-write",
    skillId: "sample-skill",
    version: "1.0.0",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    requester: "local-user-claim",
    requestedScope: "none",
    requestedTargetAgents: [],
    riskClassification: "low",
    requestedAt: "2026-12-06T00:00:00Z",
    status: "pending"
  };
  await assert.rejects(createApprovalRequest({ root, request }));
  assert.deepEqual(await snapshotTree(root), before);
});

test("approval and release validation compare persisted records to canonical hashes and scope", async (t) => {
  const root = await makeTempRoot(t);
  const fixture = await makeStoredGovernanceFixture(root);
  for (const [type, record] of [
    ["request", fixture.request],
    ["approval", fixture.approval],
    ["release", fixture.release]
  ]) {
    await writeStoredEnvelope(root, type, record);
  }

  let approvalValidation = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "validate", fixture.approval.approvalId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(approvalValidation.status, 0, approvalValidation.stderr + approvalValidation.stdout);
  assert.equal(JSON.parse(approvalValidation.stdout).ownerAuthorization, "unverified-local-claim");
  assert.equal(JSON.parse(approvalValidation.stdout).eligibleForRelease, false);

  const releaseValidation = spawnSync(process.execPath, [
    cliPath, "skills", "release", "validate", fixture.release.releaseId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(releaseValidation.status, 0, releaseValidation.stderr + releaseValidation.stdout);
  assert.equal(JSON.parse(releaseValidation.stdout).eligibleForDistribution, false);

  const metadata = await readMetadata(fixture.skillDirectory);
  metadata.provenance.record = "Changed after approval";
  await writeMetadata(fixture.skillDirectory, metadata);
  approvalValidation = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "validate", fixture.approval.approvalId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(approvalValidation.status, 1);
  assert.ok(JSON.parse(approvalValidation.stdout).errors.some((entry) =>
    entry.includes("APPROVAL_METADATA_HASH_MISMATCH")
  ));

  await writeFile(
    path.join(fixture.skillDirectory, "SKILL.md"),
    `${await readFile(path.join(fixture.skillDirectory, "SKILL.md"), "utf8")}\nChanged after approval.\n`,
    "utf8"
  );
  const contentChanged = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "validate", fixture.approval.approvalId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(contentChanged.status, 1);
  assert.ok(JSON.parse(contentChanged.stdout).errors.some((entry) =>
    entry.includes("CONTENT_HASH_MISMATCH")
  ));
});

test("revoked and expired persisted approvals are invalid and unsupported decision commands fail closed", async (t) => {
  const root = await makeTempRoot(t);
  const fixture = await makeStoredGovernanceFixture(root);
  fixture.approval.expiresAt = "2026-01-01T00:00:00Z";
  await writeStoredEnvelope(root, "request", fixture.request);
  await writeStoredEnvelope(root, "approval", fixture.approval);
  await writeStoredEnvelope(root, "release", fixture.release);

  const expired = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "validate", fixture.approval.approvalId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(expired.status, 1);
  assert.ok(JSON.parse(expired.stdout).errors.some((entry) => entry.includes("EXPIRED_APPROVAL")));

  await writeStoredEnvelope(root, "event", {
    schemaVersion: "1.0.0",
    eventId: "evt-apr-pilot-test-revoked",
    eventType: "revoked",
    subjectType: "approval",
    subjectId: fixture.approval.approvalId,
    actor: "unverified-local-claim",
    authorizationReference: "unverified-reference",
    occurredAt: "2026-12-06T00:00:00Z",
    reason: "Test-only revocation event."
  });
  const revoked = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "validate", fixture.approval.approvalId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(revoked.status, 1);
  assert.ok(JSON.parse(revoked.stdout).errors.some((entry) => entry.includes("APPROVAL_INACTIVE")));

  const unauthorized = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "approve", fixture.approval.approvalId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(unauthorized.status, 2);
  assert.match(unauthorized.stderr, /Usage:/);
});

test("release validation rejects missing approval records and mismatched approval scopes", async (t) => {
  const root = await makeTempRoot(t);
  const fixture = await makeStoredGovernanceFixture(root);
  await writeStoredEnvelope(root, "request", fixture.request);
  await writeStoredEnvelope(root, "release", fixture.release);
  const missingApproval = spawnSync(process.execPath, [
    cliPath, "skills", "release", "validate", fixture.release.releaseId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(missingApproval.status, 1);
  assert.ok(JSON.parse(missingApproval.stdout).errors.some((entry) => entry.includes("MISSING_MATCHING_APPROVAL")));

  await writeStoredEnvelope(root, "approval", fixture.approval);
  fixture.release.approvedTargetAgents = ["codex"];
  await writeStoredEnvelope(root, "release", fixture.release);
  const scopeMismatch = spawnSync(process.execPath, [
    cliPath, "skills", "release", "validate", fixture.release.releaseId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(scopeMismatch.status, 1);
  assert.ok(JSON.parse(scopeMismatch.stdout).errors.some((entry) =>
    entry.includes("RELEASE_AGENT_SCOPE_MISMATCH")
  ));

  fixture.request.requestedScope = "baseline";
  await writeStoredEnvelope(root, "request", fixture.request);
  const approvalScopeMismatch = spawnSync(process.execPath, [
    cliPath, "skills", "approval", "validate", fixture.approval.approvalId, "--root", root
  ], { encoding: "utf8" });
  assert.equal(approvalScopeMismatch.status, 1);
  assert.ok(JSON.parse(approvalScopeMismatch.stdout).errors.some((entry) =>
    entry.includes("APPROVAL_SCOPE_MISMATCH")
  ));
});

test("lifecycle transitions are explicit and invalid transitions fail closed", () => {
  assert.equal(transitionLifecycle("discovered", "proposed"), "proposed");
  assert.equal(transitionLifecycle("proposed", "validated"), "validated");
  assert.equal(transitionLifecycle("validated", "approved"), "approved");
  assert.equal(transitionLifecycle("approved", "released"), "released");
  assert.equal(transitionLifecycle("released", "distributed"), "distributed");
  assert.throws(() => transitionLifecycle("discovered", "approved"), /Invalid lifecycle transition/);
  assert.throws(() => transitionLifecycle("distributed", "validated"), /Invalid lifecycle transition/);
  assert.throws(() => transitionLifecycle("revoked", "released"), /Invalid lifecycle transition/);
});

test("approval records bind exact identity, version, hash, scope, and risk", async () => {
  const metadata = await readMetadata(pilotDirectory);
  const contentHash = await computeSkillContentHash(pilotDirectory);
  const record = {
    schemaVersion: "2.0.0",
    approvalId: "apr-sample-skill-v1",
    requestReference: "req-sample-skill-v1",
    skillId: pilotSkillId,
    version: "0.1.0",
    content: { algorithm: "sha256", sha256: contentHash },
    metadataHash: "1".repeat(64),
    approverIdentity: "owner-test",
    ownerAuthorizationRef: "owner-auth-20261206-001",
    approvalTimestamp: "2026-12-06T00:00:00Z",
    approvedScope: "host-limited",
    approvedTargetAgents: ["copilot"],
    riskClassification: "low",
    status: "approved",
    reviewRequired: true
  };

  assert.deepEqual(validateApprovalRecord(record, { metadata, contentHash }), []);
  assert.ok(validateApprovalRecord(record, { metadata, contentHash, expectedApprover: "different-owner" })
    .some((entry) => entry.code === "WRONG_APPROVER"));
  assert.ok(validateApprovalRecord(record, { metadata, contentHash, approvedAgents: ["codex"] })
    .some((entry) => entry.code === "AGENT_SCOPE_MISMATCH"));
  const wrongHash = structuredClone(record);
  wrongHash.content.sha256 = "0".repeat(64);
  assert.ok(validateApprovalRecord(wrongHash, { metadata, contentHash })
    .some((entry) => entry.code === "APPROVAL_HASH_MISMATCH"));
  const wrongVersion = structuredClone(record);
  wrongVersion.version = "0.1.1";
  assert.ok(validateApprovalRecord(wrongVersion, { metadata, contentHash })
    .some((entry) => entry.code === "APPROVAL_VERSION_MISMATCH"));
  const expired = structuredClone(record);
  expired.expiresAt = "2026-01-01T00:00:00Z";
  assert.ok(validateApprovalRecord(expired, {
    metadata,
    contentHash,
    now: new Date("2026-12-06T00:00:00Z")
  }).some((entry) => entry.code === "EXPIRED_APPROVAL"));
});

test("missing, revoked, and invalid approval scope are fail-closed", () => {
  const base = {
    schemaVersion: "2.0.0",
    approvalId: "apr-test",
    requestReference: "req-test",
    skillId: "test-skill",
    version: "1.0.0",
    content: { algorithm: "sha256", sha256: "a".repeat(64) },
    metadataHash: "b".repeat(64),
    approverIdentity: "owner",
    ownerAuthorizationRef: "owner-ref",
    approvalTimestamp: "2026-12-06T00:00:00Z",
    approvedScope: "host-limited",
    approvedTargetAgents: ["copilot"],
    riskClassification: "low",
    status: "approved"
  };
  assert.ok(validateApprovalRecord(null).some((entry) => entry.code === "INVALID_APPROVAL_RECORD"));

  const revoked = structuredClone(base);
  revoked.status = "revoked";
  assert.ok(validateApprovalRecord(revoked).some((entry) => entry.code === "INVALID_APPROVAL_STATUS"));

  const wrongScope = structuredClone(base);
  wrongScope.approvedScope = "none";
  assert.ok(validateApprovalRecord(wrongScope).some((entry) => entry.code === "INVALID_APPROVAL_SCOPE"));
});

test("release manifests are reproducible and reject duplicates and metadata tampering", async (t) => {
  const root = await makeTempRoot(t);
  const libraryRoot = await copyPilotLibrary(root);
  const sourceDirectory = path.join(libraryRoot, pilotSkillId);
  const metadata = await readMetadata(sourceDirectory);
  const metadataText = await readFile(path.join(sourceDirectory, "skill.json"), "utf8");
  const contentHash = await computeSkillContentHash(sourceDirectory);
  const metadataHash = sha256Text(metadataText);
  const approval = {
    schemaVersion: "2.0.0",
    approvalId: "apr-pilot-test",
    requestReference: "req-pilot-test",
    skillId: pilotSkillId,
    version: "0.1.0",
    content: { algorithm: "sha256", sha256: contentHash },
    metadataHash,
    approverIdentity: "owner-test",
    ownerAuthorizationRef: "owner-auth-20261206-001",
    approvalTimestamp: "2026-12-06T00:00:00Z",
    approvedScope: "host-limited",
    approvedTargetAgents: ["copilot"],
    riskClassification: "low",
    status: "approved"
  };
  const release = {
    schemaVersion: "1.0.0",
    releaseId: "rel-sample-skill-0-1-0",
    skillId: pilotSkillId,
    version: "0.1.0",
    canonicalSource: `skill-library/skills/${pilotSkillId}`,
    contentHash,
    metadataHash,
    approvalReference: approval.approvalId,
    approvedTargetAgents: ["copilot"],
    validationEvidence: [
      "node --test skill-engine/test/skill-engine.test.mjs",
      "isolated Copilot Agent Mode invocation"
    ],
    releaseTimestamp: "2026-12-06T00:00:00Z",
    lifecycleStatus: "released"
  };

  assert.deepEqual(validateReleaseManifest(release, {
    approval,
    metadata,
    contentHash,
    metadataHash
  }), []);
  assert.ok(validateReleaseManifest(release, {
    approval,
    metadata,
    contentHash,
    metadataHash,
    existingReleaseIds: [release.releaseId]
  }).some((entry) => entry.code === "DUPLICATE_RELEASE_ID"));

  const tamperedRelease = structuredClone(release);
  tamperedRelease.contentHash = "0".repeat(64);
  assert.ok(validateReleaseManifest(tamperedRelease, { approval, metadata, contentHash, metadataHash })
    .some((entry) => entry.code === "RELEASE_CONTENT_HASH_MISMATCH"));
  const tamperedMetadata = structuredClone(release);
  tamperedMetadata.metadataHash = "f".repeat(64);
  assert.ok(validateReleaseManifest(tamperedMetadata, { approval, metadata, contentHash, metadataHash })
    .some((entry) => entry.code === "RELEASE_METADATA_HASH_MISMATCH"));
});

test("publishing authorization is independent and preview-only", () => {
  const release = {
    schemaVersion: "1.0.0",
    releaseId: "rel-test-skill-1-0-0",
    skillId: "test-skill",
    version: "1.0.0",
    canonicalSource: "skill-library/skills/test-skill",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    approvalReference: "apr-test-skill",
    approvedTargetAgents: ["copilot"],
    validationEvidence: ["node --test"],
    releaseTimestamp: "2026-12-06T00:00:00Z",
    lifecycleStatus: "released"
  };
  const approval = {
    schemaVersion: "2.0.0",
    approvalId: "apr-test-skill",
    requestReference: "req-test-skill",
    skillId: "test-skill",
    version: "1.0.0",
    content: { algorithm: "sha256", sha256: "a".repeat(64) },
    metadataHash: "b".repeat(64),
    approverIdentity: "owner",
    ownerAuthorizationRef: "owner-ref",
    approvalTimestamp: "2026-12-06T00:00:00Z",
    approvedScope: "host-limited",
    approvedTargetAgents: ["copilot"],
    riskClassification: "low",
    status: "approved"
  };
  const publishingOptions = {
    approval,
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64)
  };
  assert.throws(() => preparePublishing(null, release, publishingOptions), /PUBLISHING_NOT_AUTHORIZED|publishing authorization/);
  assert.throws(() => preparePublishing({
    status: "authorized",
    authorizationRef: "owner-publish-ref",
    authorizer: "owner",
    authorizationTimestamp: "2026-12-06T00:00:00Z",
    releaseId: "rel-other"
  }, release, publishingOptions), /different release/);

  const authorization = {
    status: "authorized",
    authorizationRef: "owner-publish-ref",
    authorizer: "owner",
    authorizationTimestamp: "2026-12-06T00:00:00Z",
    releaseId: release.releaseId
  };
  assert.deepEqual(validatePublishingAuthorization(authorization, release), []);
  assert.throws(() => preparePublishing(authorization, release), /approval record is required/);
  assert.deepEqual(preparePublishing(authorization, release, {
    approval,
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64)
  }), {
    publish: false,
    mode: "preview-only",
    releaseId: release.releaseId,
    approvedTargetAgents: ["copilot"],
    authorizationRef: "owner-publish-ref"
  });
});

test("approval and release agents cannot expand beyond the approval scope", () => {
  const approval = {
    schemaVersion: "2.0.0",
    approvalId: "apr-codex-only",
    requestReference: "req-codex-only",
    skillId: "test-skill",
    version: "1.0.0",
    content: { algorithm: "sha256", sha256: "a".repeat(64) },
    metadataHash: "b".repeat(64),
    approverIdentity: "owner",
    ownerAuthorizationRef: "owner-ref",
    approvalTimestamp: "2026-12-06T00:00:00Z",
    approvedScope: "host-limited",
    approvedTargetAgents: ["codex"],
    riskClassification: "low",
    status: "approved"
  };
  const release = {
    schemaVersion: "1.0.0",
    releaseId: "rel-test-skill-1-0-0",
    skillId: "test-skill",
    version: "1.0.0",
    canonicalSource: "skill-library/skills/test-skill",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    approvalReference: approval.approvalId,
    approvedTargetAgents: ["codex", "copilot"],
    validationEvidence: ["Codex evidence unavailable; Copilot evidence unavailable"],
    releaseTimestamp: "2026-12-06T00:00:00Z",
    lifecycleStatus: "released"
  };
  assert.ok(validateReleaseManifest(release, { approval })
    .some((entry) => entry.code === "RELEASE_AGENT_SCOPE_MISMATCH"));
});

test("CLI exposes read-only inventory, validation, preview, and Copilot packaging commands", async () => {
  const inventory = spawnSync(process.execPath, [cliPath, "inventory"], { encoding: "utf8" });
  assert.equal(inventory.status, 0, inventory.stderr);
  assert.equal(JSON.parse(inventory.stdout).mode, "read-only");

  const validation = spawnSync(process.execPath, [
    cliPath,
    "validate",
    "--skill",
    "skill-engine/test/fixtures/sample-skill"
  ], { encoding: "utf8" });
  assert.equal(validation.status, 0, validation.stderr);
  assert.equal(JSON.parse(validation.stdout).valid, true);

  const preview = spawnSync(process.execPath, [cliPath, "preview"], { encoding: "utf8" });
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(JSON.parse(preview.stdout).installsFiles, false);

  const resolvedWorkspace = await mkdtemp(path.join(os.tmpdir(), "ai-skills-engine-cli-"));
  const root = await mkdtemp(path.join(os.tmpdir(), "ai-skills-engine-cli-root-"));
  const sourceDirectory = await copySample(root, `skill-library/skills/${pilotSkillId}`);
  try {
    const packageResult = spawnSync(process.execPath, [
      cliPath,
      "package-copilot",
      "--skill",
      pilotSkillId,
      "--workspace",
      resolvedWorkspace,
      "--root",
      root
    ], { encoding: "utf8" });
    assert.equal(packageResult.status, 0, packageResult.stderr);
    assert.equal(JSON.parse(packageResult.stdout).target, `.github/skills/${pilotSkillId}`);
    assert.equal(
      await computeSkillContentHash(path.join(resolvedWorkspace, ".github", "skills", pilotSkillId)),
      await computeSkillContentHash(sourceDirectory)
    );
  } finally {
    await rm(resolvedWorkspace, { recursive: true, force: true });
    await rm(root, { recursive: true, force: true });
  }
});
