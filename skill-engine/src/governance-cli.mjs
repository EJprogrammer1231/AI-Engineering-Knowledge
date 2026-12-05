import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeSkillContentHash,
  resolveSkillDirectory,
  validateSkillDirectory
} from "./skill-package.mjs";
import {
  validateApprovalRecord,
  validateReleaseManifest
} from "./governance.mjs";
import { listGovernanceRecords } from "./governance-store.mjs";
import { readTrustRegistry } from "./trust-store.mjs";
import { validateRegistry } from "./trust-registry.mjs";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));

function usage() {
  return [
    "Usage:",
    "  node skill-engine/src/cli.mjs skills review [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills request list [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills approval list [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills approval inspect <id> [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills approval validate <id> [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills release list [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills release inspect <id> [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills release validate <id> [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills trust status [--root <directory>]"
  ].join("\n");
}

function output(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function parseRoot(args) {
  let root = process.cwd();
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--root") {
      if (!args[index + 1] || args[index + 1].startsWith("--")) {
        throw new Error("--root requires a directory.");
      }
      root = path.resolve(args[index + 1]);
      index += 1;
    } else if (args[index].startsWith("--")) {
      throw new Error(`Unknown option: ${args[index]}`);
    } else {
      positional.push(args[index]);
    }
  }
  return { root, positional };
}

function sha256(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

async function findStoredRecord(root, type, id) {
  const records = await listGovernanceRecords({ root, type });
  const found = records.find((entry) => entry.id === id);
  if (!found) {
    const error = new Error(`${type} record not found: ${id}`);
    error.code = "RECORD_NOT_FOUND";
    throw error;
  }
  return found.record;
}

async function canonicalSource(root, skillId) {
  const libraryRoot = path.join(root, "skill-library", "skills");
  const directory = await resolveSkillDirectory(libraryRoot, skillId);
  const validation = await validateSkillDirectory(directory);
  if (!validation.valid) {
    return {
      errors: validation.errors.map((entry) => `${entry.code}: ${entry.message}`),
      directory
    };
  }
  const metadataBytes = await readFile(path.join(directory, "skill.json"));
  return {
    directory,
    metadata: validation.metadata,
    contentHash: await computeSkillContentHash(directory),
    metadataHash: sha256(metadataBytes),
    errors: []
  };
}

async function eventsFor(root, subjectId) {
  const events = await listGovernanceRecords({ root, type: "event" });
  return events.filter((entry) => entry.record.subjectId === subjectId);
}

async function validateApproval(root, approvalId) {
  const approval = await findStoredRecord(root, "approval", approvalId);
  const source = await canonicalSource(root, approval.skillId);
  let request = null;
  try {
    request = await findStoredRecord(root, "request", approval.requestReference);
  } catch (error) {
    if (error.code !== "RECORD_NOT_FOUND") throw error;
  }
  const errors = [
    ...validateApprovalRecord(approval, {
      metadata: source.metadata,
      contentHash: source.contentHash,
      metadataHash: source.metadataHash,
      now: new Date()
    }).map((entry) => `${entry.code}: ${entry.message}`),
    ...source.errors
  ];
  if (source.metadata &&
      (source.metadata.approval.status !== "approved" ||
       !["approved", "released", "distributed"].includes(source.metadata.lifecycleStatus) ||
       source.metadata.approval.record !== approval.approvalId)) {
    errors.push("CANONICAL_APPROVAL_STATE_MISMATCH: canonical metadata does not reference this approved decision.");
  }
  if (!request) {
    errors.push("MISSING_APPROVAL_REQUEST: the linked approval request does not exist.");
  } else {
    if (request.skillId !== approval.skillId ||
        request.version !== approval.version ||
        request.contentHash !== approval.content.sha256 ||
        request.metadataHash !== approval.metadataHash ||
        request.riskClassification !== approval.riskClassification) {
      errors.push("APPROVAL_REQUEST_MISMATCH: approval identity or hashes differ from its request.");
    }
    if (request.requestedScope !== approval.approvedScope) {
      errors.push("APPROVAL_SCOPE_MISMATCH: approval scope differs from the requested scope.");
    }
    if (approval.approvedTargetAgents.some((agent) => !request.requestedTargetAgents.includes(agent))) {
      errors.push("APPROVAL_AGENT_SCOPE_MISMATCH: approval agents exceed the requested agents.");
    }
    if (approval.approvedScope === "project-local" &&
        approval.projectReference !== request.projectReference) {
      errors.push("APPROVAL_PROJECT_SCOPE_MISMATCH: approval project differs from the requested project.");
    }
  }
  const relatedEvents = await eventsFor(root, approvalId);
  if (relatedEvents.some((entry) => ["revoked", "suspended"].includes(entry.record.eventType))) {
    errors.push("APPROVAL_INACTIVE: a revocation or suspension event exists for this approval.");
  }
  return {
    recordType: "approval",
    recordId: approvalId,
    valid: errors.length === 0,
    integrity: "record-envelope-verified",
    ownerAuthorization: "unverified-local-claim",
    eligibleForRelease: false,
    errors
  };
}

async function validateRelease(root, releaseId) {
  const release = await findStoredRecord(root, "release", releaseId);
  const errors = [];
  let approval = null;
  try {
    approval = await findStoredRecord(root, "approval", release.approvalReference);
  } catch (error) {
    if (error.code !== "RECORD_NOT_FOUND") throw error;
    errors.push(`MISSING_MATCHING_APPROVAL: ${error.message}`);
  }

  const source = await canonicalSource(root, release.skillId);
  errors.push(...source.errors);
  if (release.canonicalSource !== `skill-library/skills/${release.skillId}`) {
    errors.push("CANONICAL_SOURCE_MISMATCH: release source must match the canonical skill ID.");
  }
  errors.push(...validateReleaseManifest(release, {
    approval,
    metadata: source.metadata,
    contentHash: source.contentHash,
    metadataHash: source.metadataHash
  }).map((entry) => `${entry.code}: ${entry.message}`));

  if (approval) {
    errors.push(...validateApprovalRecord(approval, {
      metadata: source.metadata,
      contentHash: source.contentHash,
      metadataHash: source.metadataHash,
      now: new Date()
    }).map((entry) => `${entry.code}: ${entry.message}`));
    if (source.metadata &&
        (source.metadata.approval.status !== "approved" ||
         !["released", "distributed"].includes(source.metadata.lifecycleStatus) ||
         source.metadata.approval.record !== approval.approvalId)) {
      errors.push("CANONICAL_RELEASE_STATE_MISMATCH: canonical metadata does not reference this released approval.");
    }
    try {
      const request = await findStoredRecord(root, "request", approval.requestReference);
      if (request.skillId !== approval.skillId ||
          request.version !== approval.version ||
          request.contentHash !== approval.content.sha256 ||
          request.metadataHash !== approval.metadataHash ||
          request.riskClassification !== approval.riskClassification ||
          request.requestedScope !== approval.approvedScope ||
          (approval.approvedScope === "project-local" &&
           request.projectReference !== approval.projectReference) ||
          approval.approvedTargetAgents.some((agent) => !request.requestedTargetAgents.includes(agent))) {
        errors.push("APPROVAL_REQUEST_MISMATCH: linked request does not match approval identity, hash, or scope.");
      }
    } catch (error) {
      if (error.code !== "RECORD_NOT_FOUND") throw error;
      errors.push(`MISSING_APPROVAL_REQUEST: ${error.message}`);
    }
    const approvalEvents = await eventsFor(root, approval.approvalId);
    if (approvalEvents.some((entry) => ["revoked", "suspended"].includes(entry.record.eventType))) {
      errors.push("APPROVAL_INACTIVE: a revocation or suspension event exists for the linked approval.");
    }
  }
  const releaseEvents = await eventsFor(root, releaseId);
  if (releaseEvents.some((entry) => ["revoked", "suspended", "deprecated"].includes(entry.record.eventType))) {
    errors.push("RELEASE_INACTIVE: a revocation, suspension, or deprecation event exists for this release.");
  }
  return {
    recordType: "release",
    recordId: releaseId,
    valid: errors.length === 0,
    integrity: "record-envelope-verified",
    ownerAuthorization: "unverified-local-claim",
    eligibleForDistribution: false,
    errors
  };
}

function summarizeRecord(entry) {
  return {
    id: entry.id,
    type: entry.type,
    recordSha256: entry.recordSha256,
    path: entry.path
  };
}

export async function runGovernanceCli(args, { defaultRoot = path.resolve(moduleDirectory, "../..") } = {}) {
  const parsed = parseRoot(args);
  const root = parsed.root === process.cwd() ? defaultRoot : parsed.root;
  const [command, kind, action, id, ...extra] = parsed.positional;
  if (extra.length) throw new Error(usage());

  if (command !== "skills") throw new Error(usage());
  if (kind === "review" && action === undefined) {
    const records = await listGovernanceRecords({ root });
    const counts = Object.fromEntries(
      ["request", "approval", "release", "event"].map((type) => [
        type === "event" ? "events" : `${type}s`,
        records.filter((entry) => entry.type === type).length
      ])
    );
    output({
      mode: "read-only",
      root,
      ownerAuthorization: "not-configured",
      approvalActionsEnabled: false,
      releaseCreationEnabled: false,
      publishingEnabled: false,
      counts,
      records: records.map(summarizeRecord)
    });
    return 0;
  }

  if (kind === "request" && action === "list" && id === undefined) {
    const records = await listGovernanceRecords({ root, type: "request" });
    output({ mode: "read-only", records: records.map((entry) => entry.record) });
    return 0;
  }

  if (kind === "trust" && action === "status" && id === undefined) {
    const registry = await readTrustRegistry(root);
    let status = "not-configured";
    let sequence = null;
    if (registry) {
      try {
        validateRegistry(registry);
        status = "registry-present-pin-unverified";
        sequence = registry.sequence;
      } catch (error) {
        status = "corrupted";
        sequence = null;
      }
    }
    output({
      mode: "read-only",
      root,
      status,
      sequence,
      independentlyPinnedRootRequired: true,
      verificationEnabled: false,
      privilegedOperationsEnabled: false
    });
    return status === "not-configured" ? 0 : 1;
  }

  if (["approval", "release"].includes(kind) && action === "list" && id === undefined) {
    const records = await listGovernanceRecords({ root, type: kind });
    output({
      mode: "read-only",
      ownerAuthorization: "unverified-local-claim",
      records: records.map((entry) => ({
        ...summarizeRecord(entry),
        skillId: entry.record.skillId,
        version: entry.record.version,
        status: entry.record.status || entry.record.lifecycleStatus || "recorded"
      }))
    });
    return 0;
  }

  if (["approval", "release"].includes(kind) &&
      ["inspect", "validate"].includes(action) &&
      typeof id === "string" &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    const record = await findStoredRecord(root, kind, id);
    if (action === "inspect") {
      output({
        mode: "read-only",
        record,
        ownerAuthorization: "unverified-local-claim"
      });
      return 0;
    }
    const result = kind === "approval"
      ? await validateApproval(root, id)
      : await validateRelease(root, id);
    output(result);
    return result.valid ? 0 : 1;
  }

  throw new Error(usage());
}
