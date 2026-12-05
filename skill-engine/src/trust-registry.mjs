import { createHash, createPublicKey, verify } from "node:crypto";
import canonicalize from "canonicalize";
import { validateKeyPurpose } from "./key-custody.mjs";

export const TRUST_REGISTRY_SCHEMA = "1.0.0";
export const AUTHORIZATION_PAYLOAD_SCHEMA = "1.0.0";
export const TRUST_REGISTRY_DOMAIN = "AI-SKILLS-TRUST-REGISTRY\0v1\0";
export const AUTHORIZATION_DOMAIN = "AI-SKILLS-OWNER-AUTHORIZATION\0v1\0";

const ACTIONS = new Set(["skill.approve", "skill.release", "skill.publish"]);
const KEY_STATUSES = new Set(["pending", "active", "retired", "revoked"]);
const KEY_ROLES = new Set(["trust-root", "owner-approver", "owner-releaser", "owner-publisher"]);
const AUTH_TYPES = new Set(["skill-approval", "skill-release", "skill-publishing"]);
const SCOPES = new Set(["baseline", "host-limited", "project-local"]);
const RISKS = new Set(["low", "moderate", "high", "critical"]);
const TARGETS = new Set(["codex", "copilot"]);

export function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function rfc8785(value) {
  const serialized = canonicalize(value);
  if (serialized === undefined) throw new Error("Value cannot be RFC 8785 serialized.");
  return serialized;
}

export function strictJsonParse(text) {
  if (typeof text !== "string") throw new Error("JSON input must be text.");
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`Malformed JSON: ${error.message}`);
  }
  rejectDuplicateJsonKeys(text);
  return value;
}

function rejectDuplicateJsonKeys(text) {
  let position = 0;
  function whitespace() {
    while (position < text.length && /\s/.test(text[position])) position += 1;
  }
  function stringToken() {
    if (text[position] !== '"') throw new Error("Malformed JSON object key.");
    position += 1;
    let escaped = false;
    while (position < text.length) {
      const character = text[position++];
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        break;
      }
    }
  }
  function value() {
    whitespace();
    if (position >= text.length) throw new Error("Malformed JSON.");
    if (text[position] === '"') {
      stringToken();
    } else if (text[position] === "{") {
      object();
    } else if (text[position] === "[") {
      array();
    } else {
      const match = text.slice(position).match(/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
      if (!match) throw new Error("Malformed JSON primitive.");
      position += match[0].length;
    }
  }
  function object() {
    position += 1;
    whitespace();
    const keys = new Set();
    if (text[position] === "}") {
      position += 1;
      return;
    }
    while (true) {
      whitespace();
      if (text[position] !== '"') throw new Error("Malformed JSON object.");
      const start = position;
      stringToken();
      const rawKey = text.slice(start, position);
      let key;
      try {
        key = JSON.parse(rawKey);
      } catch {
        throw new Error("Malformed JSON object key.");
      }
      if (keys.has(key)) throw new Error(`Duplicate JSON object key: ${key}`);
      keys.add(key);
      whitespace();
      if (text[position++] !== ":") throw new Error("Malformed JSON object.");
      value();
      whitespace();
      if (text[position] === "}") {
        position += 1;
        return;
      }
      if (text[position++] !== ",") throw new Error("Malformed JSON object.");
    }
  }
  function array() {
    position += 1;
    whitespace();
    if (text[position] === "]") {
      position += 1;
      return;
    }
    while (true) {
      value();
      whitespace();
      if (text[position] === "]") {
        position += 1;
        return;
      }
      if (text[position++] !== ",") throw new Error("Malformed JSON array.");
    }
  }
  whitespace();
  value();
  whitespace();
  if (position !== text.length) throw new Error("Unexpected trailing JSON data.");
}

export function base64UrlEncode(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

export function base64UrlDecode(value, expectedBytes) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Malformed base64url value.");
  }
  const canonical = value.replace(/=+$/, "");
  const bytes = Buffer.from(canonical, "base64url");
  if (bytes.length === 0 || bytes.length !== expectedBytes ||
      base64UrlEncode(bytes) !== canonical) {
    throw new Error(`Invalid base64url length: expected ${expectedBytes} bytes.`);
  }
  return bytes;
}

export function deriveKeyId(publicKey) {
  return `ed25519-sha256:${sha256(publicKey)}`;
}

export function deriveFingerprint(publicKey) {
  return `SHA256:${sha256(publicKey)}`;
}

function exactKeys(value, required, optional = []) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const allowed = new Set([...required, ...optional]);
  const keys = Object.keys(value);
  return required.every((key) => Object.hasOwn(value, key)) &&
    keys.every((key) => allowed.has(key));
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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function validateRegistry(registry) {
  assert(exactKeys(registry, ["schemaVersion", "registryId", "sequence", "issuedAt", "keys", "signatures"], ["previousRegistrySha256"]),
    "Invalid registry fields.");
  assert(registry.schemaVersion === TRUST_REGISTRY_SCHEMA, "Unsupported trust registry schema.");
  assert(registry.registryId === "universal-skills-owner", "Invalid trust registry ID.");
  assert(Number.isSafeInteger(registry.sequence) && registry.sequence >= 1, "Registry sequence must be a positive safe integer.");
  assert(validTimestamp(registry.issuedAt), "Registry issuedAt must use exact UTC millisecond format.");
  assert(Array.isArray(registry.keys) && registry.keys.length > 0, "Registry keys must be a non-empty array.");
  assert(Array.isArray(registry.signatures) && registry.signatures.length > 0, "Registry signatures are required.");
  if (registry.sequence === 1) assert(!Object.hasOwn(registry, "previousRegistrySha256"), "Genesis registry must omit previousRegistrySha256.");
  else assert(typeof registry.previousRegistrySha256 === "string" &&
    /^[a-f0-9]{64}$/.test(registry.previousRegistrySha256), "Registry predecessor SHA-256 is required.");

  const keyIds = new Set();
  const fingerprints = new Set();
  const publicKeys = new Set();
  const keysById = new Map();
  const activeRoles = new Set();
  for (const key of registry.keys) {
    const required = ["keyId", "algorithm", "publicKey", "fingerprint", "role", "allowedActions", "status", "notBefore"];
    const optional = ["notAfter", "supersedes", "revokedAt", "compromiseEffectiveAt", "revocationReason"];
    assert(exactKeys(key, required, optional), "Invalid trust key fields.");
    assert(key.algorithm === "Ed25519", "Unsupported key algorithm.");
    assert(KEY_STATUSES.has(key.status), "Invalid key status.");
    assert(KEY_ROLES.has(key.role), "Invalid key role.");
    assert(validTimestamp(key.notBefore), "Key notBefore must use exact UTC millisecond format.");
    assert(Array.isArray(key.allowedActions), "Key allowedActions must be an array.");
    assert(key.allowedActions.length === new Set(key.allowedActions).size, "Duplicate key permissions.");
    assert(key.allowedActions.every((action) => ACTIONS.has(action)), "Invalid key permission.");

    const publicKey = base64UrlDecode(key.publicKey, 32);
    const keyId = deriveKeyId(publicKey);
    const fingerprint = deriveFingerprint(publicKey);
    assert(key.keyId === keyId, "Key ID does not match public-key material.");
    assert(key.fingerprint === fingerprint, "Key fingerprint does not match public-key material.");
    assert(!keyIds.has(key.keyId), "Duplicate key ID.");
    assert(!fingerprints.has(key.fingerprint), "Duplicate key fingerprint.");
    assert(!publicKeys.has(key.publicKey), "Duplicate public-key material.");
    keyIds.add(key.keyId);
    fingerprints.add(key.fingerprint);
    publicKeys.add(key.publicKey);
    keysById.set(key.keyId, key);

    if (key.role === "trust-root") {
      assert(key.allowedActions.length === 0, "Trust root cannot have operational permissions.");
      assert(key.status === "active" || key.status === "pending" || key.status === "revoked",
        "Trust-root status is invalid.");
    } else {
      validateKeyPurpose(key.role, key.allowedActions);
      if (key.status === "active") {
        assert(!activeRoles.has(key.role), `Only one active ${key.role} key is allowed.`);
        activeRoles.add(key.role);
      }
    }

    if (Object.hasOwn(key, "notAfter")) {
      assert(validTimestamp(key.notAfter), "Key notAfter must use exact UTC millisecond format.");
      assert(Date.parse(key.notAfter) >= Date.parse(key.notBefore), "Key notAfter precedes notBefore.");
    }
    if (key.status === "retired") assert(typeof key.notAfter === "string", "Retired key requires notAfter.");
    if (key.status === "revoked") {
      assert(validTimestamp(key.revokedAt), "Revoked key requires revokedAt.");
      assert(typeof key.revocationReason === "string" && key.revocationReason.length > 0,
        "Revoked key requires revocationReason.");
    }
    if (Object.hasOwn(key, "compromiseEffectiveAt")) {
      assert(validTimestamp(key.compromiseEffectiveAt), "Invalid compromiseEffectiveAt.");
    }
  }
  const orderedIds = registry.keys.map((key) => key.keyId).sort();
  assert(registry.keys.map((key) => key.keyId).every((id, index) => id === orderedIds[index]),
    "Registry keys must be sorted by keyId.");

  for (const key of registry.keys) {
    if (!Object.hasOwn(key, "supersedes")) continue;
    assert(typeof key.supersedes === "string", "Key supersedes must be a key ID.");
    const prior = keysById.get(key.supersedes);
    assert(prior && prior.role === key.role, "Superseded key must exist with the same role.");
    if (prior.supersedes === key.keyId) throw new Error("Key supersession cycle.");
  }

  const signatureIds = new Set();
  for (const signature of registry.signatures) {
    assert(exactKeys(signature, ["keyId", "algorithm", "value"]), "Invalid registry signature fields.");
    assert(signature.algorithm === "Ed25519", "Unsupported registry signature algorithm.");
    assert(!signatureIds.has(signature.keyId), "Duplicate registry signature key ID.");
    signatureIds.add(signature.keyId);
    base64UrlDecode(signature.value, 64);
  }
  assert([...signatureIds].every((id, index, list) => id === [...list].sort()[index]),
    "Registry signatures must be sorted by keyId.");
  return true;
}

export function registryBodyBytes(registry) {
  validateRegistry(registry);
  const body = { ...registry };
  delete body.signatures;
  return Buffer.from(rfc8785(body), "utf8");
}

export function verifyRegistry(registry, trustPin, options = {}) {
  validateRegistry(registry);
  if (!trustPin || typeof trustPin !== "object") throw new Error("An independently established trust pin is required.");
  assert(trustPin.algorithm === "Ed25519", "Trust pin algorithm must be Ed25519.");
  assert(typeof trustPin.keyId === "string" && typeof trustPin.fingerprint === "string" &&
    typeof trustPin.publicKey === "string", "Trust pin is incomplete.");
  const pinPublicKey = base64UrlDecode(trustPin.publicKey, 32);
  assert(trustPin.keyId === deriveKeyId(pinPublicKey), "Trust pin key ID mismatch.");
  assert(trustPin.fingerprint === deriveFingerprint(pinPublicKey), "Trust pin fingerprint mismatch.");

  if (options.minimumSequence !== undefined) {
    assert(Number.isSafeInteger(options.minimumSequence) && options.minimumSequence >= 1,
      "Invalid minimum registry sequence.");
    assert(registry.sequence >= options.minimumSequence,
      `Registry rollback detected: sequence ${registry.sequence} is below ${options.minimumSequence}.`);
  }

  const body = registryBodyBytes(registry);
  const signedBytes = Buffer.concat([Buffer.from(TRUST_REGISTRY_DOMAIN, "utf8"), body]);
  const rootKey = registry.keys.find((key) => key.keyId === trustPin.keyId);
  assert(rootKey && rootKey.role === "trust-root", "Pinned trust root is not present in the registry.");
  assert(rootKey.publicKey === trustPin.publicKey, "Registry trust root differs from pinned public key.");

  let valid = false;
  for (const signature of registry.signatures) {
    if (signature.keyId !== trustPin.keyId) continue;
    const publicKey = base64UrlDecode(rootKey.publicKey, 32);
    const signatureBytes = base64UrlDecode(signature.value, 64);
    const publicKeyObject = createPublicKey({
      key: {
        kty: "OKP",
        crv: "Ed25519",
        x: rootKey.publicKey
      },
      format: "jwk"
    });
    valid = verify(null, signedBytes, publicKeyObject, signatureBytes) || valid;
  }
  assert(valid, "Registry signature does not verify under the pinned trust root.");
  return true;
}

export function validateRegistryHistory(registries, trustPin, options = {}) {
  assert(Array.isArray(registries) && registries.length > 0, "Registry history is required.");
  let minimumSequence = options.minimumSequence;
  let previous = null;
  for (const registry of registries) {
    validateRegistry(registry);
    verifyRegistry(registry, trustPin, {
      minimumSequence: minimumSequence ?? registry.sequence
    });
    if (previous) {
      assert(registry.sequence === previous.sequence + 1,
        "Registry sequence is missing or inconsistent.");
      assert(registry.previousRegistrySha256 === sha256(Buffer.from(rfc8785(previous), "utf8")),
        "Registry predecessor reference mismatch.");
      assert(previous.registryId === registry.registryId,
        "Registry ID changed within one registry history.");
    } else {
      assert(registry.sequence === 1, "Registry history must begin at genesis sequence 1.");
      assert(!Object.hasOwn(registry, "previousRegistrySha256"),
        "Genesis registry must not have a predecessor.");
    }
    previous = registry;
  }
  return true;
}

export class TrustCheckpoint {
  constructor({ sequence = 0, registrySha256 = null } = {}) {
    assert(Number.isSafeInteger(sequence) && sequence >= 0, "Invalid trust checkpoint sequence.");
    if (registrySha256 !== null) assert(/^[a-f0-9]{64}$/.test(registrySha256),
      "Invalid trust checkpoint SHA-256.");
    this.sequence = sequence;
    this.registrySha256 = registrySha256;
  }

  accept(registry) {
    assert(registry && typeof registry === "object", "Invalid registry.");
    if (Number.isSafeInteger(registry.sequence) && registry.sequence < this.sequence) {
      throw new Error(`Registry rollback detected: ${registry.sequence} is below checkpoint ${this.sequence}.`);
    }
    validateRegistry(registry);
    if (registry.sequence < this.sequence) {
      throw new Error(`Registry rollback detected: ${registry.sequence} is below checkpoint ${this.sequence}.`);
    }
    if (registry.sequence === this.sequence && this.registrySha256 !== null) {
      const digest = sha256(Buffer.from(rfc8785(registry), "utf8"));
      if (digest !== this.registrySha256) throw new Error("Duplicate registry sequence has different content.");
    }
    if (registry.sequence > this.sequence) {
      this.sequence = registry.sequence;
      this.registrySha256 = sha256(Buffer.from(rfc8785(registry), "utf8"));
    }
  }
}
