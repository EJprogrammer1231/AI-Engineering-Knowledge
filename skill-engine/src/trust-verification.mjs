import { createHash, createPublicKey, verify } from "node:crypto";
import canonicalize from "canonicalize";
import {
  AUTHORIZATION_DOMAIN,
  base64UrlDecode,
  strictJsonParse,
  validateRegistry,
  verifyRegistry
} from "./trust-registry.mjs";

const COMMON_REQUIRED = [
  "payloadVersion",
  "authorizationType",
  "recordId",
  "skillId",
  "version",
  "contentSha256",
  "metadataSha256",
  "approvalRequestRef",
  "scope",
  "targetAgents",
  "riskLevel",
  "action",
  "keyId",
  "issuedAt"
];

function exactKeys(value, required, optional = []) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const allowed = new Set([...required, ...optional]);
  return required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => allowed.has(key));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validTimestamp(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

function validSemVer(value) {
  return typeof value === "string" &&
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(value);
}

export function canonicalizeJson(value) {
  const serialized = canonicalize(value);
  if (serialized === undefined) throw new Error("Value cannot be RFC 8785 serialized.");
  return serialized;
}

export function computeImmutableMetadataSha256(skillJsonText) {
  const metadata = strictJsonParse(skillJsonText);
  assert(metadata && typeof metadata === "object" && !Array.isArray(metadata),
    "skill.json must be a JSON object.");
  const projection = { ...metadata };
  delete projection.approval;
  delete projection.content;
  delete projection.lifecycleStatus;
  return createHash("sha256").update(canonicalizeJson(projection), "utf8").digest("hex");
}

export function validateAuthorizationPayload(payload) {
  assert(payload && typeof payload === "object" && !Array.isArray(payload),
    "Authorization payload must be an object.");
  assert(payload.payloadVersion === "1.0.0", "Unsupported authorization payload schema.");
  assert(["skill-approval", "skill-release", "skill-publishing"].includes(payload.authorizationType),
    "Unsupported authorization type.");

  let optional = ["projectReference"];
  let required = COMMON_REQUIRED;
  if (payload.authorizationType === "skill-approval") {
    optional = ["projectReference", "expiresAt"];
  } else if (payload.authorizationType === "skill-release") {
    required = [...COMMON_REQUIRED, "approvalRecordRef"];
    optional = ["projectReference", "expiresAt"];
  } else {
    required = [...COMMON_REQUIRED, "approvalRecordRef", "releaseId", "expiresAt"];
  }
  assert(exactKeys(payload, required, optional), "Authorization payload has missing or unknown fields.");
  assert(validSemVer(payload.version), "Authorization version must be exact SemVer.");
  assert(typeof payload.skillId === "string" && payload.skillId.length > 0,
    "Authorization skillId is required.");
  assert(/^apr-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.recordId) ||
    /^rel-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.recordId) ||
    /^pub-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.recordId),
    "Authorization recordId format is invalid.");
  if (payload.authorizationType === "skill-approval") assert(/^apr-/.test(payload.recordId), "Approval recordId must use apr-.");
  if (payload.authorizationType === "skill-release") assert(/^rel-/.test(payload.recordId), "Release recordId must use rel-.");
  if (payload.authorizationType === "skill-publishing") assert(/^pub-/.test(payload.recordId), "Publishing recordId must use pub-. ");
  assert(typeof payload.approvalRequestRef === "string" &&
    /^req-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.approvalRequestRef),
    "Invalid approvalRequestRef.");
  assert(/^[a-f0-9]{64}$/.test(payload.contentSha256), "Invalid contentSha256.");
  assert(/^[a-f0-9]{64}$/.test(payload.metadataSha256), "Invalid metadataSha256.");
  assert(["baseline", "host-limited", "project-local"].includes(payload.scope),
    "Invalid authorization scope.");
  assert(["low", "moderate", "high", "critical"].includes(payload.riskLevel),
    "Invalid authorization riskLevel.");
  assert(Array.isArray(payload.targetAgents) && payload.targetAgents.length > 0,
    "targetAgents must be non-empty.");
  assert(payload.targetAgents.every((target) => ["copilot", "codex"].includes(target)),
    "Invalid target agent.");
  assert(payload.targetAgents.length === new Set(payload.targetAgents).size,
    "Duplicate target agent.");
  assert(payload.targetAgents.join(",") === [...payload.targetAgents].sort((left, right) =>
    left === "codex" ? -1 : right === "codex" ? 1 : left.localeCompare(right)).join(","),
    "targetAgents must use canonical codex/copilot order.");
  assert(validTimestamp(payload.issuedAt), "issuedAt must use exact UTC millisecond format.");
  assert(typeof payload.keyId === "string" && payload.keyId.length > 0, "keyId is required.");

  if (payload.scope === "project-local") {
    assert(typeof payload.projectReference === "string" && payload.projectReference.length > 0,
      "projectReference is required for project-local scope.");
  } else {
    assert(!Object.hasOwn(payload, "projectReference"),
      "projectReference is forbidden outside project-local scope.");
  }
  if (payload.authorizationType === "skill-approval") {
    assert(payload.action === "skill.approve", "Approval action mismatch.");
  } else if (payload.authorizationType === "skill-release") {
    assert(payload.action === "skill.release", "Release action mismatch.");
    assert(typeof payload.approvalRecordRef === "string" &&
      /^apr-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.approvalRecordRef),
      "Invalid approvalRecordRef.");
  } else {
    assert(payload.action === "skill.publish", "Publishing action mismatch.");
    assert(typeof payload.approvalRecordRef === "string" &&
      /^apr-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.approvalRecordRef),
      "Invalid approvalRecordRef.");
    assert(typeof payload.releaseId === "string" &&
      /^rel-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.releaseId),
      "Invalid publishing releaseId.");
  }
  if (Object.hasOwn(payload, "expiresAt")) {
    assert(validTimestamp(payload.expiresAt), "expiresAt must use exact UTC millisecond format.");
  }
  if (payload.authorizationType === "skill-publishing") {
    const issued = Date.parse(payload.issuedAt);
    const expires = Date.parse(payload.expiresAt);
    assert(expires > issued && expires - issued <= 24 * 60 * 60 * 1000,
      "Publishing authorization expiry must be within 24 hours.");
  }
  return true;
}

export function authorizationSignedBytes(payload) {
  validateAuthorizationPayload(payload);
  return Buffer.concat([
    Buffer.from(AUTHORIZATION_DOMAIN, "utf8"),
    Buffer.from(payload.authorizationType, "utf8"),
    Buffer.from([0]),
    Buffer.from(canonicalizeJson(payload), "utf8")
  ]);
}

export function verifyAuthorization(authorization, registry, trustPin, options = {}) {
  assert(authorization && typeof authorization === "object" && !Array.isArray(authorization),
    "Authorization envelope must be an object.");
  assert(exactKeys(authorization, ["payload", "signature"]),
    "Authorization envelope has missing or unknown fields.");
  assert(exactKeys(authorization.signature, ["algorithm", "keyId", "value"]),
    "Authorization signature fields are invalid.");
  assert(authorization.signature.algorithm === "Ed25519",
    "Unsupported authorization signature algorithm.");
  validateAuthorizationPayload(authorization.payload);
  assert(authorization.signature.keyId === authorization.payload.keyId,
    "Signature key ID does not match payload key ID.");

  validateRegistry(registry);
  verifyRegistry(registry, trustPin, { minimumSequence: options.minimumSequence });
  const key = registry.keys.find((candidate) => candidate.keyId === authorization.payload.keyId);
  assert(key, "Unknown authorization key ID.");
  assert(key.status === "active", "Authorization key is not active.");
  assert(key.role === "owner-approver" ||
    key.role === "owner-releaser" ||
    key.role === "owner-publisher",
    "Operational authorization requires an owner operational key.");
  assert(key.allowedActions.includes(authorization.payload.action),
    "Key does not have permission for the authorization action.");
  const issued = Date.parse(authorization.payload.issuedAt);
  assert(Date.parse(key.notBefore) <= issued,
    "Authorization issued before key activation.");
  if (Object.hasOwn(key, "notAfter") && issued > Date.parse(key.notAfter)) {
    throw new Error("Authorization issued after key expiration.");
  }
  if (Object.hasOwn(key, "revokedAt") && issued >= Date.parse(key.revokedAt)) {
    throw new Error("Authorization uses a revoked key.");
  }
  if (Object.hasOwn(key, "compromiseEffectiveAt") && issued >= Date.parse(key.compromiseEffectiveAt)) {
    throw new Error("Authorization uses a compromised key.");
  }

  if (options.expectedContentSha256 &&
      options.expectedContentSha256 !== authorization.payload.contentSha256) {
    throw new Error("Content hash mismatch.");
  }
  if (options.expectedMetadataSha256 &&
      options.expectedMetadataSha256 !== authorization.payload.metadataSha256) {
    throw new Error("Metadata hash mismatch.");
  }
  if (options.expectedSkill) {
    assert(options.expectedSkill.skillId === authorization.payload.skillId &&
      options.expectedSkill.version === authorization.payload.version &&
      options.expectedSkill.riskLevel === authorization.payload.riskLevel,
      "Authorization does not match expected skill identity or risk.");
  }

  const now = options.now instanceof Date ? options.now : new Date();
  assert(!Number.isNaN(now.getTime()), "Trusted current time is invalid.");
  const clockTolerance = options.clockToleranceMs ?? 5 * 60 * 1000;
  assert(issued <= now.getTime() + clockTolerance, "Authorization issuedAt is too far in the future.");
  if (Object.hasOwn(authorization.payload, "expiresAt") &&
      Date.parse(authorization.payload.expiresAt) <= now.getTime()) {
    throw new Error("Authorization has expired.");
  }

  const signatureBytes = base64UrlDecode(authorization.signature.value, 64);
  const publicKeyObject = createPublicKey({
    key: {
      kty: "OKP",
      crv: "Ed25519",
      x: key.publicKey
    },
    format: "jwk"
  });
  assert(verify(null, authorizationSignedBytes(authorization.payload), publicKeyObject, signatureBytes),
    "Ed25519 signature verification failed.");
  return {
    valid: true,
    authorizationType: authorization.payload.authorizationType,
    keyId: key.keyId,
    registrySequence: registry.sequence
  };
}
