import { createHash } from "node:crypto";

export const LIFECYCLE_TRANSITIONS = Object.freeze({
  discovered: ["proposed", "rejected"],
  proposed: ["validated", "rejected", "suspended"],
  validated: ["approved", "rejected", "suspended"],
  approved: ["released", "revoked", "suspended"],
  released: ["distributed", "deprecated", "revoked"],
  distributed: ["deprecated", "revoked"],
  suspended: ["proposed", "validated", "approved", "rejected", "revoked"],
  deprecated: ["revoked"],
  rejected: [],
  revoked: []
});

export const RISK_LEVELS = Object.freeze(["low", "moderate", "high", "critical"]);
export const APPROVED_AGENTS = Object.freeze(["copilot", "codex"]);
export const APPROVAL_SCOPES = Object.freeze(["baseline", "host-limited", "project-local"]);

function issue(code, message) {
  return { code, message };
}

function isIsoTimestamp(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
    return false;
  }
  const parsed = new Date(value);
  const normalized = value.includes(".") ? value : value.replace("Z", ".000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === normalized;
}

export function sha256Text(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function transitionLifecycle(currentStatus, nextStatus) {
  if (!Object.hasOwn(LIFECYCLE_TRANSITIONS, currentStatus)) {
    throw new Error(`Unknown current lifecycle status: ${currentStatus}`);
  }
  if (!LIFECYCLE_TRANSITIONS[currentStatus].includes(nextStatus)) {
    throw new Error(`Invalid lifecycle transition: ${currentStatus} -> ${nextStatus}`);
  }
  return nextStatus;
}

export function validateApprovalRecord(record, options = {}) {
  const errors = [];
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return [issue("INVALID_APPROVAL_RECORD", "Approval record must be an object.")];
  }

  const legacyV1 = record.schemaVersion === "1.0.0";
  if (!legacyV1 && record.schemaVersion !== "2.0.0") {
    errors.push(issue("INVALID_APPROVAL_SCHEMA", "Approval schemaVersion must be 1.0.0 or persisted v2 2.0.0."));
  }
  if (typeof record.approvalId !== "string" || !/^apr-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.approvalId)) {
    errors.push(issue("INVALID_APPROVAL_ID", "approvalId must use the apr-<id> format."));
  }
  if (!legacyV1 &&
      (typeof record.requestReference !== "string" || !/^req-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.requestReference))) {
    errors.push(issue("INVALID_APPROVAL_REQUEST_REFERENCE", "requestReference must identify an approval request."));
  }
  if (typeof record.skillId !== "string" || !record.skillId) errors.push(issue("INVALID_APPROVAL_SKILL_ID", "skillId is required."));
  if (typeof record.version !== "string" || !record.version) errors.push(issue("INVALID_APPROVAL_VERSION", "version is required."));
  if (record.content?.algorithm !== "sha256" || !/^[a-f0-9]{64}$/.test(record.content?.sha256 || "")) {
    errors.push(issue("INVALID_APPROVAL_HASH", "Approval must contain a 64-character lowercase SHA-256 content hash."));
  }
  if (!legacyV1 && !/^[a-f0-9]{64}$/.test(record.metadataHash || "")) {
    errors.push(issue("INVALID_APPROVAL_METADATA_HASH", "Approval must contain a lowercase SHA-256 metadata hash."));
  }
  if (typeof record.approverIdentity !== "string" || !record.approverIdentity.trim()) {
    errors.push(issue("INVALID_APPROVER", "approverIdentity is required."));
  }
  if (typeof record.ownerAuthorizationRef !== "string" || !record.ownerAuthorizationRef.trim()) {
    errors.push(issue("INVALID_AUTHORIZATION_REF", "ownerAuthorizationRef is required."));
  }
  if (!isIsoTimestamp(record.approvalTimestamp)) {
    errors.push(issue("INVALID_APPROVAL_TIMESTAMP", "approvalTimestamp must be an ISO UTC timestamp."));
  }
  if (!(legacyV1 ? ["none", ...APPROVAL_SCOPES] : APPROVAL_SCOPES).includes(record.approvedScope)) {
    errors.push(issue("INVALID_APPROVAL_SCOPE", "approvedScope is invalid."));
  }
  if (!Array.isArray(record.approvedTargetAgents) ||
      record.approvedTargetAgents.length === 0 ||
      record.approvedTargetAgents.some((agent) => !APPROVED_AGENTS.includes(agent)) ||
      new Set(record.approvedTargetAgents).size !== record.approvedTargetAgents.length) {
    errors.push(issue("INVALID_APPROVED_AGENTS", "approvedTargetAgents must be a unique, non-empty list of copilot/codex."));
  }
  if (!RISK_LEVELS.includes(record.riskClassification)) {
    errors.push(issue("INVALID_RISK_CLASSIFICATION", "riskClassification is invalid."));
  }
  if (record.status !== "approved") errors.push(issue("INVALID_APPROVAL_STATUS", "Approval status must be approved."));
  if (record.reviewRequired !== undefined && typeof record.reviewRequired !== "boolean") {
    errors.push(issue("INVALID_REVIEW_REQUIREMENT", "reviewRequired must be boolean."));
  }
  if (record.expiresAt !== undefined) {
    if (!isIsoTimestamp(record.expiresAt)) {
      errors.push(issue("INVALID_EXPIRATION", "expiresAt must be an ISO UTC timestamp."));
    } else if (options.now instanceof Date &&
               !Number.isNaN(options.now.getTime()) &&
               Date.parse(record.expiresAt) <= options.now.getTime()) {
      errors.push(issue("EXPIRED_APPROVAL", "Approval has expired."));
    }
  }
  if (record.approvedScope === "host-limited" && record.approvedTargetAgents.length === 0) {
    errors.push(issue("SCOPE_AGENT_MISMATCH", "Host-limited approval must name approved agents."));
  }
  if (!legacyV1 && record.approvedScope === "project-local" &&
      (typeof record.projectReference !== "string" || !record.projectReference.trim())) {
    errors.push(issue("MISSING_PROJECT_SCOPE", "Project-local approval must name its project reference."));
  }
  if (legacyV1 && record.approvedScope === "none" && record.approvedTargetAgents.length > 0) {
    errors.push(issue("SCOPE_AGENT_MISMATCH", "An approval with none scope cannot name approved agents."));
  }

  const metadata = options.metadata;
  if (metadata) {
    if (record.skillId !== metadata.id) errors.push(issue("APPROVAL_ID_MISMATCH", "Approval skillId differs from metadata id."));
    if (record.version !== metadata.version) errors.push(issue("APPROVAL_VERSION_MISMATCH", "Approval version differs from metadata version."));
    if (record.riskClassification !== metadata.riskClassification) {
      errors.push(issue("APPROVAL_RISK_MISMATCH", "Approval risk classification differs from metadata."));
    }
  }
  if (options.contentHash && record.content.sha256 !== options.contentHash) {
    errors.push(issue("APPROVAL_HASH_MISMATCH", "Approval content hash differs from canonical content."));
  }
  if (options.metadataHash && record.metadataHash !== options.metadataHash) {
    errors.push(issue("APPROVAL_METADATA_HASH_MISMATCH", "Approval metadata hash differs from canonical metadata."));
  }
  if (options.expectedApprover && record.approverIdentity !== options.expectedApprover) {
    errors.push(issue("WRONG_APPROVER", "Approver identity does not match the required approver."));
  }
  if (options.approvedAgents) {
    const mismatch = record.approvedTargetAgents.some((agent) => !options.approvedAgents.includes(agent));
    if (mismatch) errors.push(issue("AGENT_SCOPE_MISMATCH", "Approval targets an agent outside the requested scope."));
  }
  return errors;
}

export function validateReleaseManifest(manifest, options = {}) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return [issue("INVALID_RELEASE_MANIFEST", "Release manifest must be an object.")];
  }

  if (manifest.schemaVersion !== "1.0.0") errors.push(issue("INVALID_RELEASE_SCHEMA", "Release schemaVersion must be 1.0.0."));
  if (typeof manifest.releaseId !== "string" || !/^rel-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.releaseId)) {
    errors.push(issue("INVALID_RELEASE_ID", "releaseId must use the rel-<id> format."));
  }
  if (typeof manifest.skillId !== "string" || !manifest.skillId) errors.push(issue("INVALID_RELEASE_SKILL_ID", "skillId is required."));
  if (typeof manifest.version !== "string" || !manifest.version) errors.push(issue("INVALID_RELEASE_VERSION", "version is required."));
  if (typeof manifest.canonicalSource !== "string" || !manifest.canonicalSource.startsWith("skill-library/skills/")) {
    errors.push(issue("INVALID_CANONICAL_SOURCE", "canonicalSource must point below skill-library/skills/."));
  }
  if (!/^[a-f0-9]{64}$/.test(manifest.contentHash || "")) errors.push(issue("INVALID_RELEASE_CONTENT_HASH", "contentHash must be lowercase SHA-256."));
  if (!/^[a-f0-9]{64}$/.test(manifest.metadataHash || "")) errors.push(issue("INVALID_RELEASE_METADATA_HASH", "metadataHash must be lowercase SHA-256."));
  if (typeof manifest.approvalReference !== "string" || !manifest.approvalReference) {
    errors.push(issue("INVALID_APPROVAL_REFERENCE", "approvalReference is required."));
  }
  if (!Array.isArray(manifest.approvedTargetAgents) ||
      manifest.approvedTargetAgents.length === 0 ||
      manifest.approvedTargetAgents.some((agent) => !APPROVED_AGENTS.includes(agent)) ||
      new Set(manifest.approvedTargetAgents).size !== manifest.approvedTargetAgents.length) {
    errors.push(issue("INVALID_RELEASE_AGENTS", "approvedTargetAgents must be unique copilot/codex names."));
  }
  if (!Array.isArray(manifest.validationEvidence) || manifest.validationEvidence.length === 0 ||
      manifest.validationEvidence.some((entry) => typeof entry !== "string" || !entry.trim())) {
    errors.push(issue("INVALID_VALIDATION_EVIDENCE", "validationEvidence must contain at least one non-empty string."));
  }
  if (!isIsoTimestamp(manifest.releaseTimestamp)) {
    errors.push(issue("INVALID_RELEASE_TIMESTAMP", "releaseTimestamp must be an ISO UTC timestamp."));
  }
  if (!["released", "distributed", "deprecated", "revoked"].includes(manifest.lifecycleStatus)) {
    errors.push(issue("INVALID_RELEASE_LIFECYCLE", "lifecycleStatus is not a release lifecycle status."));
  }

  const approval = options.approval;
  if (approval) {
    if (manifest.approvalReference !== approval.approvalId) {
      errors.push(issue("APPROVAL_REFERENCE_MISMATCH", "Release approvalReference differs from approval record ID."));
    }
    if (manifest.skillId !== approval.skillId) errors.push(issue("RELEASE_APPROVAL_SKILL_MISMATCH", "Release skillId differs from approval."));
    if (manifest.version !== approval.version) errors.push(issue("RELEASE_APPROVAL_VERSION_MISMATCH", "Release version differs from approval."));
    if (manifest.contentHash !== approval.content.sha256) errors.push(issue("RELEASE_APPROVAL_HASH_MISMATCH", "Release content hash differs from approval."));
    const mismatch = manifest.approvedTargetAgents.some((agent) => !approval.approvedTargetAgents.includes(agent));
    if (mismatch) errors.push(issue("RELEASE_AGENT_SCOPE_MISMATCH", "Release target agents exceed approval scope."));
  }
  if (options.metadata) {
    if (manifest.skillId !== options.metadata.id) errors.push(issue("RELEASE_ID_MISMATCH", "Release skillId differs from metadata id."));
    if (manifest.version !== options.metadata.version) errors.push(issue("RELEASE_VERSION_MISMATCH", "Release version differs from metadata version."));
  }
  if (options.contentHash && manifest.contentHash !== options.contentHash) {
    errors.push(issue("RELEASE_CONTENT_HASH_MISMATCH", "Release content hash differs from canonical content."));
  }
  if (options.metadataHash && manifest.metadataHash !== options.metadataHash) {
    errors.push(issue("RELEASE_METADATA_HASH_MISMATCH", "Release metadata hash differs from canonical metadata."));
  }
  if (options.existingReleaseIds?.includes(manifest.releaseId)) {
    errors.push(issue("DUPLICATE_RELEASE_ID", "releaseId already exists."));
  }
  return errors;
}

export function validatePublishingAuthorization(authorization, releaseManifest) {
  const errors = [];
  if (!authorization || typeof authorization !== "object") {
    return [issue("PUBLISHING_NOT_AUTHORIZED", "Separate publishing authorization is required.")];
  }
  if (authorization.status !== "authorized") errors.push(issue("PUBLISHING_NOT_AUTHORIZED", "Publishing authorization status must be authorized."));
  if (typeof authorization.authorizationRef !== "string" || !authorization.authorizationRef.trim()) {
    errors.push(issue("INVALID_PUBLISHING_AUTHORIZATION_REF", "authorizationRef is required."));
  }
  if (typeof authorization.authorizer !== "string" || !authorization.authorizer.trim()) {
    errors.push(issue("INVALID_PUBLISHING_AUTHORIZER", "authorizer is required."));
  }
  if (!isIsoTimestamp(authorization.authorizationTimestamp)) {
    errors.push(issue("INVALID_PUBLISHING_AUTHORIZATION_TIMESTAMP", "authorizationTimestamp must be an ISO UTC timestamp."));
  }
  if (authorization.releaseId !== releaseManifest?.releaseId) {
    errors.push(issue("PUBLISHING_RELEASE_MISMATCH", "Publishing authorization is for a different release."));
  }
  return errors;
}

export function preparePublishing(authorization, releaseManifest, options = {}) {
  if (!options.approval) {
    throw new Error("Cannot prepare publishing: an approval record is required.");
  }
  const approvalErrors = validateApprovalRecord(options.approval, {
    metadata: options.metadata,
    contentHash: options.contentHash,
    now: options.now
  });
  if (approvalErrors.length) {
    throw new Error(`Cannot prepare publishing: ${approvalErrors.map((entry) => entry.message).join("; ")}`);
  }
  const releaseErrors = validateReleaseManifest(releaseManifest, {
    approval: options.approval,
    metadata: options.metadata,
    contentHash: options.contentHash,
    metadataHash: options.metadataHash
  });
  if (releaseErrors.length) {
    throw new Error(`Cannot prepare publishing: ${releaseErrors.map((entry) => entry.message).join("; ")}`);
  }
  const authorizationErrors = validatePublishingAuthorization(authorization, releaseManifest);
  if (authorizationErrors.length) {
    throw new Error(`Cannot prepare publishing: ${authorizationErrors.map((entry) => entry.message).join("; ")}`);
  }
  return {
    publish: false,
    mode: "preview-only",
    releaseId: releaseManifest.releaseId,
    approvedTargetAgents: [...releaseManifest.approvedTargetAgents],
    authorizationRef: authorization.authorizationRef
  };
}
