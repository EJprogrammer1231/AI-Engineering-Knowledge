import assert from "node:assert/strict";
import {
  createPublicKey,
  createPrivateKey,
  generateKeyPairSync,
  sign
} from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  TrustCheckpoint,
  base64UrlEncode,
  deriveFingerprint,
  deriveKeyId,
  registryBodyBytes,
  rfc8785,
  sha256,
  strictJsonParse,
  validateRegistry,
  validateRegistryHistory,
  verifyRegistry
} from "../src/trust-registry.mjs";
import {
  authorizationSignedBytes,
  computeImmutableMetadataSha256,
  validateAuthorizationPayload,
  verifyAuthorization
} from "../src/trust-verification.mjs";
import {
  bootstrapTrustRoot,
  recoverTrustRoot,
  verifyRegistryHistoryFromCheckpoint,
  verifyRegistryWithIndependentState
} from "../src/trust-bootstrap.mjs";
import {
  validateKeyCustodyProvider,
  validateKeyPurpose
} from "../src/key-custody.mjs";

function generatedKey() {
  const pair = generateKeyPairSync("ed25519");
  const publicJwk = pair.publicKey.export({ format: "jwk" });
  return {
    publicKey: publicJwk,
    privateKey: pair.privateKey
  };
}

function rootKeyRecord(pair, status = "active") {
  return {
    keyId: deriveKeyId(Buffer.from(pair.publicKey.x, "base64url")),
    algorithm: "Ed25519",
    publicKey: pair.publicKey.x,
    fingerprint: deriveFingerprint(Buffer.from(pair.publicKey.x, "base64url")),
    role: "trust-root",
    allowedActions: [],
    status,
    notBefore: "2026-12-06T00:00:00.000Z"
  };
}

function operationalKeyRecord(pair, allowedActions, status = "active", extras = {}) {
  return {
    keyId: deriveKeyId(Buffer.from(pair.publicKey.x, "base64url")),
    algorithm: "Ed25519",
    publicKey: pair.publicKey.x,
    fingerprint: deriveFingerprint(Buffer.from(pair.publicKey.x, "base64url")),
    role: "owner-approver",
    allowedActions,
    status,
    notBefore: "2026-12-06T00:00:00.000Z",
    ...extras
  };
}

function registryFixture() {
  const root = generatedKey();
  const approval = generatedKey();
  const rootRecord = rootKeyRecord(root);
  const approvalRecord = operationalKeyRecord(approval, ["skill.approve"]);
  const registry = {
    schemaVersion: "1.0.0",
    registryId: "universal-skills-owner",
    sequence: 1,
    issuedAt: "2026-12-06T00:00:00.000Z",
    keys: [approvalRecord, rootRecord].sort((left, right) => left.keyId.localeCompare(right.keyId)),
    signatures: [{
      keyId: rootRecord.keyId,
      algorithm: "Ed25519",
      value: "A".repeat(86)
    }]
  };
  const body = registryBodyBytes(registry);
  const domain = Buffer.from("AI-SKILLS-TRUST-REGISTRY\0v1\0", "utf8");
  registry.signatures[0].value = base64UrlEncode(sign(null, Buffer.concat([domain, body]), root.privateKey));
  const pin = {
    algorithm: "Ed25519",
    keyId: rootRecord.keyId,
    fingerprint: rootRecord.fingerprint,
    publicKey: rootRecord.publicKey
  };
  return { root, approval, rootRecord, approvalRecord, registry, pin };
}

function signedRegistry({ root, rootRecord, keys, sequence, previousRegistrySha256 }) {
  const registry = {
    schemaVersion: "1.0.0",
    registryId: "universal-skills-owner",
    sequence,
    issuedAt: `2026-12-06T00:00:${String(sequence).padStart(2, "0")}.000Z`,
    keys: [...keys].sort((left, right) => left.keyId.localeCompare(right.keyId)),
    signatures: [{
      keyId: rootRecord.keyId,
      algorithm: "Ed25519",
      value: "A".repeat(86)
    }]
  };
  if (previousRegistrySha256) registry.previousRegistrySha256 = previousRegistrySha256;
  const domain = Buffer.from("AI-SKILLS-TRUST-REGISTRY\0v1\0", "utf8");
  registry.signatures[0].value = base64UrlEncode(sign(
    null,
    Buffer.concat([domain, registryBodyBytes(registry)]),
    root.privateKey
  ));
  return registry;
}

function trustStateFor(registry, pin) {
  return {
    trustPin: pin,
    checkpoint: {
      sequence: registry.sequence,
      registrySha256: sha256(Buffer.from(rfc8785(registry), "utf8"))
    }
  };
}

async function ephemeralTrustStateProvider(initialState = null) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "ai-skills-trust-m8-"));
  const statePath = path.join(directory, "trust-state.json");
  async function readState() {
    try {
      return JSON.parse(await readFile(statePath, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }
  async function writeState(state) {
    await writeFile(statePath, JSON.stringify(state), { encoding: "utf8" });
  }
  if (initialState) await writeState(initialState);
  return {
    async readTrustState() {
      return readState();
    },
    async initializeTrustStateIfAbsent(next) {
      if (await readState()) return false;
      await writeState(next);
      return true;
    },
    async advanceTrustCheckpointIfUnchanged(expectedState, next) {
      const state = await readState();
      if (!state || rfc8785(state) !== rfc8785(expectedState)) return false;
      state.checkpoint = next;
      await writeState(state);
      return true;
    },
    async replaceTrustStateIfUnchanged(expected, next) {
      const state = await readState();
      if (!state || rfc8785(state) !== rfc8785(expected)) return false;
      await writeState(next);
      return true;
    },
    async dispose() {
      await rm(directory, { recursive: true, force: true });
    }
  };
}

function approvalPayload(fixture) {
  return {
    payloadVersion: "1.0.0",
    authorizationType: "skill-approval",
    recordId: "apr-test-1",
    skillId: "test-skill",
    version: "1.0.0",
    contentSha256: "a".repeat(64),
    metadataSha256: "b".repeat(64),
    approvalRequestRef: "req-test-1",
    scope: "host-limited",
    targetAgents: ["codex", "copilot"],
    riskLevel: "low",
    action: "skill.approve",
    keyId: fixture.approvalRecord.keyId,
    issuedAt: "2026-12-06T00:00:00.000Z"
  };
}

function signedApproval(fixture, payload = approvalPayload(fixture)) {
  const signature = sign(null, authorizationSignedBytes(payload), fixture.approval.privateKey);
  return {
    payload,
    signature: {
      algorithm: "Ed25519",
      keyId: payload.keyId,
      value: base64UrlEncode(signature)
    }
  };
}

test("valid Ed25519 registry and approval signatures verify", () => {
  const fixture = registryFixture();
  assert.equal(verifyRegistry(fixture.registry, fixture.pin), true);
  const authorization = signedApproval(fixture);
  assert.equal(verifyAuthorization(authorization, fixture.registry, fixture.pin, {
    now: new Date("2026-12-06T00:01:00.000Z"),
    expectedContentSha256: "a".repeat(64),
    expectedMetadataSha256: "b".repeat(64)
  }).valid, true);
});

test("release authorization requires a separately purposed release key", () => {
  const fixture = registryFixture();
  const releaser = generatedKey();
  const releaserRecord = operationalKeyRecord(releaser, ["skill.release"]);
  releaserRecord.role = "owner-releaser";
  const registry = signedRegistry({
    root: fixture.root,
    rootRecord: fixture.rootRecord,
    keys: [fixture.rootRecord, fixture.approvalRecord, releaserRecord],
    sequence: 1
  });
  const payload = approvalPayload(fixture);
  payload.authorizationType = "skill-release";
  payload.recordId = "rel-test-1";
  payload.action = "skill.release";
  payload.approvalRecordRef = "apr-test-1";
  payload.keyId = releaserRecord.keyId;
  const authorization = {
    payload,
    signature: {
      algorithm: "Ed25519",
      keyId: releaserRecord.keyId,
      value: base64UrlEncode(sign(null, authorizationSignedBytes(payload), releaser.privateKey))
    }
  };
  assert.equal(verifyAuthorization(authorization, registry, fixture.pin, {
    now: new Date("2026-12-06T00:01:00.000Z")
  }).valid, true);

  const confusedPayload = { ...payload, keyId: fixture.approvalRecord.keyId };
  const confused = {
    payload: confusedPayload,
    signature: {
      algorithm: "Ed25519",
      keyId: confusedPayload.keyId,
      value: base64UrlEncode(sign(null, authorizationSignedBytes(confusedPayload), fixture.approval.privateKey))
    }
  };
  assert.throws(() => verifyAuthorization(confused, registry, fixture.pin, {
    now: new Date("2026-12-06T00:01:00.000Z")
  }), /permission/i);
});

test("invalid signatures and wrong public keys fail closed", () => {
  const fixture = registryFixture();
  const authorization = signedApproval(fixture);
  authorization.signature.value = base64UrlEncode(Buffer.alloc(64, 7));
  assert.throws(() => verifyAuthorization(authorization, fixture.registry, fixture.pin, {
    now: new Date("2026-12-06T00:01:00.000Z")
  }),
    /signature verification failed/i);

  const wrong = generatedKey();
  const wrongPayload = approvalPayload(fixture);
  wrongPayload.keyId = deriveKeyId(Buffer.from(wrong.publicKey.x, "base64url"));
  assert.throws(() => verifyAuthorization(signedApproval(fixture, wrongPayload),
    fixture.registry, fixture.pin, { now: new Date("2026-12-06T00:01:00.000Z") }),
    /unknown authorization key/i);
});

test("unknown key, wrong permission, revoked and expired keys fail", () => {
  const fixture = registryFixture();
  const unknown = signedApproval(fixture);
  unknown.payload.keyId = "ed25519-sha256:" + "c".repeat(64);
  unknown.signature.keyId = unknown.payload.keyId;
  assert.throws(() => verifyAuthorization(unknown, fixture.registry, fixture.pin, {
    now: new Date("2026-12-06T00:01:00.000Z")
  }), /unknown authorization key/i);

  const releasePayload = approvalPayload(fixture);
  releasePayload.authorizationType = "skill-release";
  releasePayload.recordId = "rel-test-1";
  releasePayload.action = "skill.publish";
  releasePayload.approvalRecordRef = "apr-test-1";
  assert.throws(() => verifyAuthorization(signedApproval(fixture, releasePayload),
    fixture.registry, fixture.pin, { now: new Date("2026-12-06T00:01:00.000Z") }),
    /action mismatch/i);

  const revokedRegistry = structuredClone(fixture.registry);
  const key = revokedRegistry.keys.find((entry) => entry.keyId === fixture.approvalRecord.keyId);
  key.status = "revoked";
  key.revokedAt = "2026-12-06T00:00:00.000Z";
  key.revocationReason = "test compromise";
  assert.throws(() => verifyAuthorization(signedApproval(fixture),
    revokedRegistry, fixture.pin, { now: new Date("2026-12-06T00:01:00.000Z") }),
    /signature|not active|revoked key/i);

  const expiredRegistry = structuredClone(fixture.registry);
  const expiredKey = expiredRegistry.keys.find((entry) => entry.keyId === fixture.approvalRecord.keyId);
  expiredKey.notAfter = "2026-12-06T00:00:00.000Z";
  const expiredPayload = approvalPayload(fixture);
  expiredPayload.issuedAt = "2026-12-07T00:00:00.000Z";
  assert.throws(() => verifyAuthorization(signedApproval(fixture, expiredPayload),
    expiredRegistry, fixture.pin, { now: new Date("2026-12-07T00:01:00.000Z") }),
    /signature|expiration|after key/i);
});

test("domain separation and payload modification fail", () => {
  const fixture = registryFixture();
  const authorization = signedApproval(fixture);
  authorization.payload.skillId = "changed-skill";
  assert.throws(() => verifyAuthorization(authorization, fixture.registry, fixture.pin, {
    now: new Date("2026-12-06T00:01:00.000Z")
  }),
    /signature verification failed/i);

  const releaseAuthorization = signedApproval(fixture);
  releaseAuthorization.payload.authorizationType = "skill-release";
  releaseAuthorization.payload.recordId = "rel-test-1";
  releaseAuthorization.payload.action = "skill.release";
  releaseAuthorization.payload.approvalRecordRef = "apr-test-1";
  assert.throws(() => verifyAuthorization(releaseAuthorization,
    fixture.registry, fixture.pin, { now: new Date("2026-12-06T00:01:00.000Z") }),
    /permission|signature verification failed/i);
});

test("canonicalization mismatch and malformed payload fail", () => {
  const fixture = registryFixture();
  const payload = approvalPayload(fixture);
  const rawNonCanonicalBytes = Buffer.from(JSON.stringify(payload), "utf8");
  const signature = sign(null, rawNonCanonicalBytes, fixture.approval.privateKey);
  assert.throws(() => verifyAuthorization({
    payload,
    signature: { algorithm: "Ed25519", keyId: payload.keyId, value: base64UrlEncode(signature) }
  }, fixture.registry, fixture.pin, {
    now: new Date("2026-12-06T00:01:00.000Z")
  }), /signature verification failed/i);

  const malformed = approvalPayload(fixture);
  malformed.unknown = "reject";
  assert.throws(() => validateAuthorizationPayload(malformed), /missing or unknown/i);
  assert.throws(() => strictJsonParse('{"a":1,"a":2}'), /duplicate json object key/i);
});

test("content, metadata and publishing expiry mismatch fail", () => {
  const fixture = registryFixture();
  const authorization = signedApproval(fixture);
  assert.throws(() => verifyAuthorization(authorization, fixture.registry, fixture.pin, {
    expectedContentSha256: "f".repeat(64)
  }), /content hash mismatch/i);
  assert.throws(() => verifyAuthorization(authorization, fixture.registry, fixture.pin, {
    expectedMetadataSha256: "f".repeat(64)
  }), /metadata hash mismatch/i);

  const publishing = approvalPayload(fixture);
  publishing.authorizationType = "skill-publishing";
  publishing.recordId = "pub-test-1";
  publishing.action = "skill.publish";
  publishing.approvalRecordRef = "apr-test-1";
  publishing.releaseId = "rel-test-1";
  publishing.expiresAt = "2026-12-07T00:00:00.001Z";
  assert.throws(() => validateAuthorizationPayload(publishing), /within 24 hours/i);
});

test("unsupported algorithms, malformed payload and immutable metadata are rejected", () => {
  const fixture = registryFixture();
  const authorization = signedApproval(fixture);
  authorization.signature.algorithm = "RSA";
  assert.throws(() => verifyAuthorization(authorization, fixture.registry, fixture.pin),
    /unsupported authorization signature/i);
  const badRegistry = structuredClone(fixture.registry);
  badRegistry.keys[0].algorithm = "ECDSA";
  assert.throws(() => validateRegistry(badRegistry), /unsupported key algorithm/i);
  const metadata = '{"schemaVersion":"1.0.0","id":"x","approval":{"status":"approved"},"content":{"sha256":"a"},"lifecycleStatus":"approved","riskClassification":"low"}';
  assert.match(computeImmutableMetadataSha256(metadata), /^[a-f0-9]{64}$/);
  assert.throws(() => computeImmutableMetadataSha256('{"id":"x","id":"y"}'), /duplicate json object key/i);
});

test("registry rollback, duplicate sequence, missing predecessor and tampering fail", () => {
  const fixture = registryFixture();
  const checkpoint = new TrustCheckpoint();
  checkpoint.accept(fixture.registry);
  assert.throws(() => checkpoint.accept({
    ...fixture.registry,
    sequence: fixture.registry.sequence - 1
  }), /rollback/i);

  const tampered = structuredClone(fixture.registry);
  tampered.issuedAt = "2026-12-06T00:00:01.000Z";
  assert.throws(() => verifyRegistry(tampered, fixture.pin), /signature/i);

  const later = structuredClone(fixture.registry);
  later.sequence = 2;
  later.previousRegistrySha256 = sha256(Buffer.from(rfc8785(fixture.registry), "utf8"));
  assert.throws(() => validateRegistryHistory([fixture.registry, later], fixture.pin),
    /signature/i);

  assert.throws(() => checkpoint.accept({
    ...fixture.registry,
    sequence: 1,
    issuedAt: "2026-12-06T00:00:02.000Z"
  }), /different content/i);
});

test("operational keys are purpose-separated and custody providers cannot export private keys", () => {
    assert.equal(validateKeyPurpose("owner-approver", ["skill.approve"]), true);
    assert.equal(validateKeyPurpose("owner-releaser", ["skill.release"]), true);
    assert.equal(validateKeyPurpose("owner-publisher", ["skill.publish"]), true);
    assert.throws(() => validateKeyPurpose("owner-approver", ["skill.release"]),
      /purpose and permissions/i);
    assert.throws(() => validateKeyPurpose("owner-approver", ["skill.approve", "skill.release"]),
      /purpose and permissions/i);
    assert.equal(validateKeyCustodyProvider({
      createKey() {},
      getPublicKey() {},
      sign() {},
      destroyKey() {}
    }), true);
    assert.throws(() => validateKeyCustodyProvider({
      createKey() {},
      getPublicKey() {},
      sign() {},
      destroyKey() {},
      exportPrivateKey() {}
    }), /must not expose private-key export/i);

    const fixture = registryFixture();
    const confused = structuredClone(fixture.registry);
    const key = confused.keys.find((entry) => entry.keyId === fixture.approvalRecord.keyId);
    key.allowedActions = ["skill.approve", "skill.release"];
    assert.throws(() => validateRegistry(confused), /purpose and permissions/i);

    const duplicatePurpose = structuredClone(fixture.registry);
    duplicatePurpose.keys.push(operationalKeyRecord(generatedKey(), ["skill.approve"]));
    duplicatePurpose.keys.sort((left, right) => left.keyId.localeCompare(right.keyId));
    assert.throws(() => validateRegistry(duplicatePurpose), /only one active owner-approver/i);
});

test("bootstrap requires an independently confirmed fingerprint and cannot replace an existing anchor", async (t) => {
    const fixture = registryFixture();
    const provider = await ephemeralTrustStateProvider();
    t.after(() => provider.dispose());
    const ownerConfirmation = {
      async confirmTrustRootFingerprint({ fingerprint }) {
        return fingerprint;
      }
    };
    const result = await bootstrapTrustRoot({
      registry: fixture.registry,
      trustPin: fixture.pin,
      ownerConfirmation,
      trustStateProvider: provider
    });
    assert.deepEqual(result, {
      status: "bootstrapped",
      fingerprint: fixture.pin.fingerprint,
      sequence: 1
    });
    assert.deepEqual(await provider.readTrustState(), trustStateFor(fixture.registry, fixture.pin));

    const second = registryFixture();
    await assert.rejects(bootstrapTrustRoot({
      registry: second.registry,
      trustPin: second.pin,
      ownerConfirmation,
      trustStateProvider: provider
    }), /already established/i);

    const unconfirmedProvider = await ephemeralTrustStateProvider();
    t.after(() => unconfirmedProvider.dispose());
    await assert.rejects(bootstrapTrustRoot({
      registry: fixture.registry,
      trustPin: fixture.pin,
      ownerConfirmation: {
        async confirmTrustRootFingerprint() {
          return "SHA256:" + "0".repeat(64);
        }
      },
      trustStateProvider: unconfirmedProvider
    }), /not independently confirmed/i);
    assert.equal(await unconfirmedProvider.readTrustState(), null);

    const substitutedRootProvider = await ephemeralTrustStateProvider();
    t.after(() => substitutedRootProvider.dispose());
    const substitutedRoot = rootKeyRecord(generatedKey());
    const substitutedPin = {
      algorithm: "Ed25519",
      keyId: substitutedRoot.keyId,
      fingerprint: substitutedRoot.fingerprint,
      publicKey: substitutedRoot.publicKey
    };
    await assert.rejects(bootstrapTrustRoot({
      registry: fixture.registry,
      trustPin: substitutedPin,
      ownerConfirmation,
      trustStateProvider: substitutedRootProvider
    }), /pinned trust root|trust pin key ID/i);
    assert.equal(await substitutedRootProvider.readTrustState(), null);
});

test("M7 registry verification remains readable while bootstrap requires an active root", async (t) => {
    const fixture = registryFixture();
    const pendingRootRecord = { ...fixture.rootRecord, status: "pending" };
    const pendingRegistry = signedRegistry({
      root: fixture.root,
      rootRecord: pendingRootRecord,
      keys: [pendingRootRecord, fixture.approvalRecord],
      sequence: 1
    });
    assert.equal(verifyRegistry(pendingRegistry, fixture.pin), true);

    const provider = await ephemeralTrustStateProvider();
    t.after(() => provider.dispose());
    await assert.rejects(bootstrapTrustRoot({
      registry: pendingRegistry,
      trustPin: fixture.pin,
      ownerConfirmation: {
        async confirmTrustRootFingerprint({ fingerprint }) {
          return fingerprint;
        }
      },
      trustStateProvider: provider
    }), /require the pinned active trust root/i);
    assert.equal(await provider.readTrustState(), null);
});

test("independent checkpoints reject rollback, conflicting content, and missing registry links", async (t) => {
    const fixture = registryFixture();
    const checkpoint = trustStateFor(fixture.registry, fixture.pin).checkpoint;
    const next = signedRegistry({
      root: fixture.root,
      rootRecord: fixture.rootRecord,
      keys: fixture.registry.keys,
      sequence: 2,
      previousRegistrySha256: checkpoint.registrySha256
    });
    assert.deepEqual(verifyRegistryHistoryFromCheckpoint([next], fixture.pin, checkpoint), {
      sequence: 2,
      registrySha256: sha256(Buffer.from(rfc8785(next), "utf8"))
    });
    assert.throws(() => verifyRegistryHistoryFromCheckpoint(
      [fixture.registry],
      fixture.pin,
      { ...checkpoint, sequence: 2 }
    ), /rollback|below/i);
    const wrongLink = signedRegistry({
      root: fixture.root,
      rootRecord: fixture.rootRecord,
      keys: fixture.registry.keys,
      sequence: 2,
      previousRegistrySha256: "f".repeat(64)
    });
    assert.throws(() => verifyRegistryHistoryFromCheckpoint([wrongLink], fixture.pin, checkpoint),
      /predecessor/i);

    const provider = await ephemeralTrustStateProvider(trustStateFor(fixture.registry, fixture.pin));
    t.after(() => provider.dispose());
    assert.deepEqual(await verifyRegistryWithIndependentState({
      registries: [next],
      trustStateProvider: provider
    }), {
      valid: true,
      fingerprint: fixture.pin.fingerprint,
      sequence: 2,
      registrySha256: sha256(Buffer.from(rfc8785(next), "utf8"))
    });
    await assert.rejects(verifyRegistryWithIndependentState({
      registries: [fixture.registry],
      trustStateProvider: provider
    }), /below/i);
    await assert.rejects(verifyRegistryWithIndependentState({
      registries: [next],
      trustStateProvider: null
    }), /independent trust-state provider/i);
    await assert.rejects(verifyRegistryWithIndependentState({
      registries: [next],
      trustStateProvider: {
        async readTrustState() {
          return trustStateFor(fixture.registry, fixture.pin);
        },
        async advanceTrustCheckpointIfUnchanged() {
          return false;
        }
      }
    }), /checkpoint update failed or raced/i);
});

test("trust recovery requires authorization bound to the existing checkpoint and preserves its sequence", async (t) => {
    const fixture = registryFixture();
    const initialState = trustStateFor(fixture.registry, fixture.pin);
    const replacement = generatedKey();
    const replacementRootRecord = rootKeyRecord(replacement);
    const replacementPin = {
      algorithm: "Ed25519",
      keyId: replacementRootRecord.keyId,
      fingerprint: replacementRootRecord.fingerprint,
      publicKey: replacementRootRecord.publicKey
    };
    const recoveryRegistry = signedRegistry({
      root: replacement,
      rootRecord: replacementRootRecord,
      keys: [replacementRootRecord, fixture.approvalRecord],
      sequence: 2,
      previousRegistrySha256: initialState.checkpoint.registrySha256
    });
    const provider = await ephemeralTrustStateProvider(initialState);
    t.after(() => provider.dispose());
    const unauthorizedOwner = {
      async authorizeTrustRootRecovery() {
        return { authorized: false };
      },
      async confirmTrustRootFingerprint({ fingerprint }) {
        return fingerprint;
      }
    };
    await assert.rejects(recoverTrustRoot({
      registry: recoveryRegistry,
      replacementTrustPin: replacementPin,
      ownerConfirmation: unauthorizedOwner,
      trustStateProvider: provider
    }), /authorization is missing, invalid/i);
    assert.deepEqual(await provider.readTrustState(), initialState);

    const ownerConfirmation = {
      async authorizeTrustRootRecovery({ currentFingerprint, replacementFingerprint, checkpoint }) {
        return {
          authorized: true,
          authorizationId: "recovery-test-1",
          currentFingerprint,
          replacementFingerprint,
          checkpointSequence: checkpoint.sequence,
          checkpointSha256: checkpoint.registrySha256
        };
      },
      async confirmTrustRootFingerprint({ fingerprint }) {
        return fingerprint;
      }
    };
    const recovered = await recoverTrustRoot({
      registry: recoveryRegistry,
      replacementTrustPin: replacementPin,
      ownerConfirmation,
      trustStateProvider: provider
    });
    assert.equal(recovered.status, "recovered");
    assert.equal(recovered.sequence, initialState.checkpoint.sequence + 1);
    const finalState = await provider.readTrustState();
    assert.equal(finalState.trustPin.fingerprint, replacementPin.fingerprint);
    assert.equal(finalState.checkpoint.sequence, 2);

    const resetAttempt = await ephemeralTrustStateProvider(initialState);
    t.after(() => resetAttempt.dispose());
    const resetRegistry = signedRegistry({
      root: replacement,
      rootRecord: replacementRootRecord,
      keys: [replacementRootRecord],
      sequence: 1
    });
    await assert.rejects(recoverTrustRoot({
      registry: resetRegistry,
      replacementTrustPin: replacementPin,
      ownerConfirmation,
      trustStateProvider: resetAttempt
    }), /continue the independently retained registry sequence/i);
});

test("key rotation and supersession preserve monotonic history", () => {
    const fixture = registryFixture();
    const replacement = generatedKey();
    const replacementRecord = operationalKeyRecord(replacement, ["skill.approve"], "active", {
      supersedes: fixture.approvalRecord.keyId
    });
  const next = structuredClone(fixture.registry);
  next.sequence = 2;
  next.issuedAt = "2026-12-06T00:01:00.000Z";
  next.previousRegistrySha256 = sha256(Buffer.from(rfc8785(fixture.registry), "utf8"));
  next.keys = [...next.keys, replacementRecord].sort((left, right) => left.keyId.localeCompare(right.keyId));
  const retiredKey = next.keys.find((key) => key.keyId === fixture.approvalRecord.keyId);
  retiredKey.status = "retired";
  retiredKey.notAfter = "2026-12-06T00:01:00.000Z";
  next.signatures = [{
    keyId: fixture.rootRecord.keyId,
    algorithm: "Ed25519",
    value: "A".repeat(86)
  }];
  const body = registryBodyBytes(next);
  const domain = Buffer.from("AI-SKILLS-TRUST-REGISTRY\0v1\0", "utf8");
  next.signatures[0].value = base64UrlEncode(sign(null, Buffer.concat([domain, body]), fixture.root.privateKey));
  assert.doesNotThrow(() => validateRegistry(next));
  assert.throws(() => verifyAuthorization(signedApproval(fixture),
    next, fixture.pin, { now: new Date("2026-12-06T00:02:00.000Z") }),
    /not active|unknown authorization key/i);
  const rotationPayload = approvalPayload(fixture);
  rotationPayload.keyId = replacementRecord.keyId;
  const replacementSignature = sign(null, authorizationSignedBytes(rotationPayload), replacement.privateKey);
  assert.doesNotThrow(() => verifyAuthorization({
    payload: rotationPayload,
    signature: {
      algorithm: "Ed25519",
      keyId: replacementRecord.keyId,
      value: base64UrlEncode(replacementSignature)
    }
  }, next, fixture.pin, { now: new Date("2026-12-06T00:02:00.000Z") }));
});

test("corrupted registry and concurrent stale updates fail", () => {
  const fixture = registryFixture();
  const corrupted = structuredClone(fixture.registry);
  corrupted.keys[0].publicKey = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  assert.throws(() => validateRegistry(corrupted), /public-key|fingerprint|key id/i);

  const first = structuredClone(fixture.registry);
  first.sequence = 2;
  const second = structuredClone(fixture.registry);
  second.sequence = 2;
  second.issuedAt = "2026-12-06T00:00:02.000Z";
  const checkpoint = new TrustCheckpoint();
  checkpoint.accept(fixture.registry);
  assert.throws(() => checkpoint.accept({
    ...second,
    issuedAt: "2026-12-06T00:00:02.000Z"
  }), /different content|rollback|predecessor/i);
});
