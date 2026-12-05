import assert from "node:assert/strict";
import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
  verify
} from "node:crypto";
import canonicalize from "canonicalize";
import test from "node:test";

const OWNER_AUTH_DOMAIN = Buffer.from("M12-TEST-OWNER-AUTHORIZATION\0v1\0", "utf8");
const CHECKPOINT_DOMAIN = Buffer.from("M12-TEST-WITNESS-CHECKPOINT\0v1\0", "utf8");
const RECOVERY_DOMAIN = Buffer.from("M12-TEST-RECOVERY-AUTHORIZATION\0v1\0", "utf8");
const AUTHORIZATION_MAX_AGE_MS = 2 * 60 * 1000;

function canonical(value) {
  const serialized = canonicalize(value);
  assert.notEqual(serialized, undefined);
  return serialized;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function digest(value) {
  return sha256(Buffer.from(canonical(value), "utf8"));
}

function signedBytes(domain, payload) {
  return Buffer.concat([domain, Buffer.from(canonical(payload), "utf8")]);
}

function signPayload(privateKey, domain, payload) {
  return sign(null, signedBytes(domain, payload), privateKey).toString("base64url");
}

function verifyPayload(publicJwk, domain, payload, signature) {
  const publicKey = createPublicKey({ key: publicJwk, format: "jwk" });
  return verify(
    null,
    signedBytes(domain, payload),
    publicKey,
    Buffer.from(signature, "base64url")
  );
}

function keyPair() {
  return generateKeyPairSync("ed25519");
}

function publicJwk(pair) {
  return pair.publicKey.export({ format: "jwk" });
}

function operationFixture() {
  return {
    action: "skill.approve",
    target: "skill-library/skills/example-skill",
    skillId: "example-skill",
    version: "1.2.3",
    contentSha256: "a".repeat(64),
    metadataSha256: "b".repeat(64),
    scope: "host-limited",
    targetAgents: ["codex"],
    requestReference: "req-m12-example"
  };
}

function createOwnerAssertion(operation, owner, options = {}) {
  const issuedAt = options.issuedAt ?? "2030-01-01T00:00:00.000Z";
  const issuedTime = Date.parse(issuedAt);
  const payload = {
    authorizationId: randomUUID(),
    nonce: randomBytes(32).toString("base64url"),
    audience: options.audience ?? "m12-test-verifier",
    ownerIdentity: options.ownerIdentity ?? "ephemeral-owner-key-1",
    operation: structuredClone(operation),
    operationSha256: digest(operation),
    displayedOperationSha256: digest(operation),
    explicitConfirmation: options.explicitConfirmation ?? true,
    issuedAt,
    expiresAt: options.expiresAt ??
      new Date(issuedTime + AUTHORIZATION_MAX_AGE_MS).toISOString()
  };
  return {
    payload,
    signature: signPayload(owner.privateKey, OWNER_AUTH_DOMAIN, payload)
  };
}

function consumeOwnerAssertion(assertion, expectedOperation, ownerDirectory, consumed, options = {}) {
  assert.ok(assertion && assertion.payload && typeof assertion.payload === "object",
    "Owner authorization assertion is required.");
  const payload = assertion.payload;
  assert.equal(payload.audience, options.audience ?? "m12-test-verifier",
    "Authorization audience mismatch.");
  assert.equal(payload.explicitConfirmation, true,
    "Explicit confirmation is required.");
  assert.equal(payload.operationSha256, digest(payload.operation),
    "Authorization operation digest is invalid.");
  assert.equal(payload.displayedOperationSha256, digest(payload.operation),
    "Displayed operation digest does not match signed operation.");
  assert.equal(canonical(payload.operation), canonical(expectedOperation),
    "Authorization is for a different operation.");
  assert.ok(/^[A-Za-z0-9_-]{43}$/.test(payload.nonce),
    "Authorization nonce is malformed.");
  assert.ok(typeof payload.authorizationId === "string" && payload.authorizationId.length > 0,
    "Authorization ID is required.");

  const issuedAt = Date.parse(payload.issuedAt);
  const expiresAt = Date.parse(payload.expiresAt);
  const now = options.now ?? Date.parse("2030-01-01T00:00:30.000Z");
  assert.ok(Number.isFinite(issuedAt) && Number.isFinite(expiresAt) &&
    issuedAt <= now && expiresAt > now &&
    expiresAt - issuedAt <= AUTHORIZATION_MAX_AGE_MS,
  "Authorization is expired, not yet valid, or exceeds the test maximum age.");

  const owner = ownerDirectory.get(payload.ownerIdentity);
  assert.ok(owner, "Owner identity is not enrolled in the isolated test directory.");
  assert.ok(verifyPayload(owner, OWNER_AUTH_DOMAIN, payload, assertion.signature),
    "Owner authorization signature is invalid.");
  assert.ok(!consumed.authorizationIds.has(payload.authorizationId) &&
    !consumed.nonces.has(payload.nonce),
  "Authorization ID or nonce has already been consumed.");

  consumed.authorizationIds.add(payload.authorizationId);
  consumed.nonces.add(payload.nonce);
  return { authorized: true, authorizationId: payload.authorizationId };
}

function createSignerSet(prefix, role, count = 3, previous = { sequence: 0, digest: "0".repeat(64) }) {
  const members = Array.from({ length: count }, (_, index) => {
    const pair = keyPair();
    return {
      id: `${prefix}-${index + 1}`,
      pair,
      state: { sequence: previous.sequence, digest: previous.digest }
    };
  });
  const roster = {
    version: 1,
    role,
    members: members.map((member) => ({
      id: member.id,
      publicKey: publicJwk(member.pair)
    }))
  };
  return { members, roster, rosterDigest: digest(roster) };
}

function checkpointDigest(checkpoint) {
  return digest(checkpoint.body);
}

function issueCheckpoint(signerSet, previous, options = {}) {
  const body = {
    logId: "m12-isolated-test-log",
    sequence: previous.sequence + 1,
    previousCheckpointDigest: previous.digest,
    registryDigest: options.registryDigest ?? sha256(randomBytes(32)),
    issuedAt: options.issuedAt ?? "2030-01-01T00:00:00.000Z",
    checkpointId: randomUUID(),
    witnessSetVersion: signerSet.roster.version,
    witnessSetDigest: signerSet.rosterDigest
  };
  const signatures = options.signers.map((member) => {
    assert.equal(member.state.sequence, previous.sequence,
      "Witness signer sequence is not monotonic.");
    assert.equal(member.state.digest, previous.digest,
      "Witness signer predecessor does not match.");
    return {
      signerId: member.id,
      signature: signPayload(member.pair.privateKey, CHECKPOINT_DOMAIN, body)
    };
  });
  const checkpoint = { body, signatures };
  const nextState = { sequence: body.sequence, digest: checkpointDigest(checkpoint) };
  for (const member of options.signers) member.state = nextState;
  return checkpoint;
}

function verifyThresholdSignatures(signatures, roster, domain, payload, threshold) {
  assert.ok(Array.isArray(signatures), "Signer assertions are required.");
  const members = new Map(roster.members.map((member) => [member.id, member.publicKey]));
  const seen = new Set();
  let validCount = 0;
  for (const assertion of signatures) {
    assert.ok(assertion && typeof assertion.signerId === "string" &&
      typeof assertion.signature === "string", "Malformed signer assertion.");
    assert.ok(!seen.has(assertion.signerId), "Duplicate signer is not allowed.");
    seen.add(assertion.signerId);
    const publicKey = members.get(assertion.signerId);
    assert.ok(publicKey, "Signer is not in the independently pinned test roster.");
    assert.ok(verifyPayload(publicKey, domain, payload, assertion.signature),
      "Signer assertion is invalid.");
    validCount += 1;
  }
  assert.ok(validCount >= threshold, `Signer quorum not met: ${validCount}/${threshold}.`);
  return validCount;
}

function verifyCheckpoint(checkpoint, options) {
  assert.ok(checkpoint && checkpoint.body, "Checkpoint is unavailable.");
  const { body } = checkpoint;
  const { pinnedRoster, previous, now, maxAgeMs, threshold = 2 } = options;
  assert.equal(body.witnessSetDigest, digest(pinnedRoster),
    "Checkpoint witness roster does not match the independently pinned roster.");
  assert.equal(body.sequence, previous.sequence + 1,
    "Checkpoint sequence is not the next monotonic value.");
  assert.equal(body.previousCheckpointDigest, previous.digest,
    "Checkpoint continuity proof does not match the retained predecessor.");
  const issuedAt = Date.parse(body.issuedAt);
  assert.ok(Number.isFinite(issuedAt) && issuedAt <= now &&
    now - issuedAt <= maxAgeMs,
  "Checkpoint is stale or has a future timestamp.");
  verifyThresholdSignatures(
    checkpoint.signatures,
    pinnedRoster,
    CHECKPOINT_DOMAIN,
    body,
    threshold
  );
  return { valid: true, sequence: body.sequence, digest: checkpointDigest(checkpoint) };
}

async function readRequiredCheckpoint(provider) {
  assert.ok(provider && typeof provider.readLatestCheckpoint === "function",
    "Independent checkpoint provider is required.");
  const checkpoint = await provider.readLatestCheckpoint();
  assert.ok(checkpoint, "Independent checkpoint provider returned no checkpoint.");
  return checkpoint;
}

function makeRecoveryOperation(previous, replacementFingerprint, newRegistryDigest) {
  return {
    action: "trust.root.replace",
    target: "owner-trust-registry",
    oldRootFingerprint: `SHA256:${"c".repeat(64)}`,
    replacementRootFingerprint: replacementFingerprint,
    checkpointSequence: previous.sequence,
    checkpointDigest: previous.digest,
    newRegistryDigest,
    scope: "trust-domain"
  };
}

function issueRecoveryAuthorization(signerSet, operation, options = {}) {
  const issuedAt = options.issuedAt ?? "2030-01-01T00:00:00.000Z";
  const issuedTime = Date.parse(issuedAt);
  const payload = {
    recoveryId: randomUUID(),
    nonce: randomBytes(32).toString("base64url"),
    audience: "m12-isolated-recovery-verifier",
    custodianSetDigest: signerSet.rosterDigest,
    operation: structuredClone(operation),
    operationSha256: digest(operation),
    issuedAt,
    expiresAt: options.expiresAt ??
      new Date(issuedTime + AUTHORIZATION_MAX_AGE_MS).toISOString()
  };
  return {
    payload,
    signatures: options.signers.map((member) => ({
      signerId: member.id,
      signature: signPayload(member.pair.privateKey, RECOVERY_DOMAIN, payload)
    }))
  };
}

function verifyRecoveryAuthorization(authorization, options) {
  assert.ok(authorization && authorization.payload, "Recovery authorization is required.");
  const { payload } = authorization;
  const { expectedOperation, pinnedCustodians, previous, nextCheckpoint,
    pinnedWitnesses, consumed, now, maxAgeMs, threshold = 2 } = options;
  assert.equal(payload.audience, "m12-isolated-recovery-verifier",
    "Recovery verifier audience mismatch.");
  assert.equal(payload.custodianSetDigest, digest(pinnedCustodians),
    "Recovery custodian roster is not pinned.");
  assert.equal(payload.operationSha256, digest(payload.operation),
    "Recovery operation digest is invalid.");
  assert.equal(canonical(payload.operation), canonical(expectedOperation),
    "Recovery assertion is bound to a different operation.");
  assert.notEqual(payload.operation.oldRootFingerprint,
    payload.operation.replacementRootFingerprint,
  "Root replacement must change the root fingerprint.");
  assert.equal(payload.operation.checkpointSequence, previous.sequence,
    "Recovery does not bind the retained checkpoint sequence.");
  assert.equal(payload.operation.checkpointDigest, previous.digest,
    "Recovery does not bind the retained checkpoint digest.");
  const issuedAt = Date.parse(payload.issuedAt);
  const expiresAt = Date.parse(payload.expiresAt);
  assert.ok(Number.isFinite(issuedAt) && Number.isFinite(expiresAt) &&
    issuedAt <= now && expiresAt > now &&
    expiresAt - issuedAt <= AUTHORIZATION_MAX_AGE_MS,
  "Recovery authorization is stale or expired.");
  assert.ok(!consumed.recoveryIds.has(payload.recoveryId) &&
    !consumed.nonces.has(payload.nonce),
  "Recovery authorization or nonce has already been consumed.");
  verifyThresholdSignatures(
    authorization.signatures,
    pinnedCustodians,
    RECOVERY_DOMAIN,
    payload,
    threshold
  );
  assert.equal(nextCheckpoint.body.registryDigest, expectedOperation.newRegistryDigest,
    "Replacement registry digest does not match the recovery authorization.");
  const checkpoint = verifyCheckpoint(nextCheckpoint, {
    pinnedRoster: pinnedWitnesses,
    previous,
    now,
    maxAgeMs,
    threshold: 2
  });
  consumed.recoveryIds.add(payload.recoveryId);
  consumed.nonces.add(payload.nonce);
  return { recovered: true, checkpoint };
}

test("owner assertion binds the exact protected operation and enrolled signing identity", () => {
  const owner = keyPair();
  const ownerDirectory = new Map([["ephemeral-owner-key-1", publicJwk(owner)]]);
  const operation = operationFixture();
  const assertion = createOwnerAssertion(operation, owner);
  const consumed = { authorizationIds: new Set(), nonces: new Set() };

  assert.equal(consumeOwnerAssertion(assertion, operation, ownerDirectory, consumed).authorized, true);
  for (const change of [
    { ...operation, action: "skill.release" },
    { ...operation, target: "another-skill" },
    { ...operation, version: "1.2.4" },
    { ...operation, contentSha256: "d".repeat(64) },
    { ...operation, metadataSha256: "e".repeat(64) },
    { ...operation, scope: "baseline" },
    { ...operation, targetAgents: ["copilot"] }
  ]) {
    assert.throws(() => consumeOwnerAssertion(
      createOwnerAssertion(operation, owner),
      change,
      ownerDirectory,
      { authorizationIds: new Set(), nonces: new Set() }
    ), /different operation/i);
  }
  assert.throws(() => consumeOwnerAssertion(
    createOwnerAssertion(operation, owner, { audience: "different-verifier" }),
    operation,
    ownerDirectory,
    { authorizationIds: new Set(), nonces: new Set() }
  ), /audience mismatch/i);
  assert.throws(() => consumeOwnerAssertion(
    createOwnerAssertion(operation, owner, { ownerIdentity: "unregistered-identity" }),
    operation,
    ownerDirectory,
    { authorizationIds: new Set(), nonces: new Set() }
  ), /not enrolled/i);
});

test("owner assertions use unique authorization IDs and cryptographic nonces", () => {
  const owner = keyPair();
  const issued = Array.from({ length: 32 }, () =>
    createOwnerAssertion(operationFixture(), owner).payload);
  assert.equal(new Set(issued.map((item) => item.authorizationId)).size, issued.length);
  assert.equal(new Set(issued.map((item) => item.nonce)).size, issued.length);
});

test("owner assertion expiry, invalid signature, and absent confirmation fail closed", () => {
  const owner = keyPair();
  const ownerDirectory = new Map([["ephemeral-owner-key-1", publicJwk(owner)]]);
  const operation = operationFixture();
  const consumed = { authorizationIds: new Set(), nonces: new Set() };
  assert.throws(() => consumeOwnerAssertion(
    createOwnerAssertion(operation, owner, {
      issuedAt: "2030-01-01T00:00:00.000Z",
      expiresAt: "2030-01-01T00:00:01.000Z"
    }),
    operation,
    ownerDirectory,
    consumed,
    { now: Date.parse("2030-01-01T00:00:02.000Z") }
  ), /expired/i);

  const altered = createOwnerAssertion(operation, owner);
  altered.signature = signPayload(keyPair().privateKey, OWNER_AUTH_DOMAIN, altered.payload);
  assert.throws(() => consumeOwnerAssertion(
    altered, operation, ownerDirectory,
    { authorizationIds: new Set(), nonces: new Set() }
  ), /signature is invalid/i);
  assert.throws(() => consumeOwnerAssertion(
    createOwnerAssertion(operation, owner, { explicitConfirmation: false }),
    operation,
    ownerDirectory,
    { authorizationIds: new Set(), nonces: new Set() }
  ), /explicit confirmation/i);
});

test("owner authorization is consumed once, including concurrent replay attempts", async () => {
  const owner = keyPair();
  const ownerDirectory = new Map([["ephemeral-owner-key-1", publicJwk(owner)]]);
  const operation = operationFixture();
  const assertion = createOwnerAssertion(operation, owner);
  const consumed = { authorizationIds: new Set(), nonces: new Set() };
  const attempts = await Promise.allSettled(Array.from({ length: 8 }, () =>
    Promise.resolve().then(() =>
      consumeOwnerAssertion(assertion, operation, ownerDirectory, consumed)
    )));

  assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
  assert.equal(attempts.filter((attempt) => attempt.status === "rejected").length, 7);
});

test("one compromised witness cannot meet quorum, but two colluding witnesses can", () => {
  const previous = { sequence: 0, digest: sha256("isolated-m12-genesis") };
  const signers = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const checkpoint = issueCheckpoint(signers, previous, {
    signers: signers.members.slice(0, 2)
  });
  const result = verifyCheckpoint(checkpoint, {
    pinnedRoster: signers.roster,
    previous,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  });
  assert.equal(result.valid, true);

  const oneWitness = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const singleSignature = issueCheckpoint(oneWitness, previous, {
    signers: oneWitness.members.slice(0, 1)
  });
  assert.throws(() => verifyCheckpoint(singleSignature, {
    pinnedRoster: oneWitness.roster,
    previous,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }), /quorum not met/i);

  const colluding = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const conflictingHead = issueCheckpoint(colluding, previous, {
    signers: colluding.members.slice(0, 2),
    registryDigest: sha256("simulated-conflicting-head")
  });
  assert.equal(verifyCheckpoint(conflictingHead, {
    pinnedRoster: colluding.roster,
    previous,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }).valid, true);
});

test("checkpoint rejects duplicate signers and witness-roster substitution", () => {
  const previous = { sequence: 0, digest: sha256("isolated-m12-genesis") };
  const signers = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const checkpoint = issueCheckpoint(signers, previous, {
    signers: signers.members.slice(0, 2)
  });
  const duplicate = {
    ...checkpoint,
    signatures: [checkpoint.signatures[0], checkpoint.signatures[0]]
  };
  assert.throws(() => verifyCheckpoint(duplicate, {
    pinnedRoster: signers.roster,
    previous,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }), /duplicate signer/i);

  const substituted = createSignerSet("attacker-witness", "checkpoint-witness", 3, previous);
  const forged = issueCheckpoint(substituted, previous, {
    signers: substituted.members.slice(0, 2)
  });
  assert.throws(() => verifyCheckpoint(forged, {
    pinnedRoster: signers.roster,
    previous,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }), /roster does not match/i);
});

test("checkpoint chain requires the exact next sequence and predecessor digest", () => {
  const previous = { sequence: 0, digest: sha256("isolated-m12-genesis") };
  const signers = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const first = issueCheckpoint(signers, previous, { signers: signers.members });
  const firstVerified = verifyCheckpoint(first, {
    pinnedRoster: signers.roster,
    previous,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  });
  const nextPrevious = { sequence: first.body.sequence, digest: firstVerified.digest };
  const second = issueCheckpoint(signers, nextPrevious, { signers: signers.members });
  assert.equal(verifyCheckpoint(second, {
    pinnedRoster: signers.roster,
    previous: nextPrevious,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }).sequence, 2);

  const brokenLink = structuredClone(second);
  brokenLink.body.previousCheckpointDigest = "f".repeat(64);
  assert.throws(() => verifyCheckpoint(brokenLink, {
    pinnedRoster: signers.roster,
    previous: nextPrevious,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }), /continuity proof/i);
  assert.throws(() => verifyCheckpoint(second, {
    pinnedRoster: signers.roster,
    previous: { sequence: 0, digest: previous.digest },
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }), /next monotonic value/i);
});

test("checkpoint maximum age and unavailable provider fail closed", async () => {
  const previous = { sequence: 0, digest: sha256("isolated-m12-genesis") };
  const signers = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const stale = issueCheckpoint(signers, previous, {
    signers: signers.members,
    issuedAt: "2030-01-01T00:00:00.000Z"
  });
  assert.throws(() => verifyCheckpoint(stale, {
    pinnedRoster: signers.roster,
    previous,
    now: Date.parse("2030-01-01T00:02:00.000Z"),
    maxAgeMs: 60_000
  }), /stale/i);
  await assert.rejects(readRequiredCheckpoint(null), /provider is required/i);
  await assert.rejects(readRequiredCheckpoint({
    async readLatestCheckpoint() {
      throw new Error("simulated provider unavailable");
    }
  }), /simulated provider unavailable/i);
  await assert.rejects(readRequiredCheckpoint({
    async readLatestCheckpoint() {
      return null;
    }
  }), /returned no checkpoint/i);
});

test("one compromised custodian is insufficient; two colluding custodians can authorize a replacement", () => {
  const previous = { sequence: 8, digest: sha256("retained-checkpoint-8") };
  const witnesses = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const custodians = createSignerSet("simulated-custodian", "recovery-custodian");
  const replacementFingerprint = `SHA256:${"d".repeat(64)}`;
  const newRegistryDigest = sha256("replacement-root-registry-at-sequence-9");
  const operation = makeRecoveryOperation(previous, replacementFingerprint, newRegistryDigest);
  const authorization = issueRecoveryAuthorization(custodians, operation, {
    signers: custodians.members.slice(0, 2)
  });
  const nextCheckpoint = issueCheckpoint(witnesses, previous, {
    signers: witnesses.members,
    registryDigest: newRegistryDigest
  });
  const consumed = { recoveryIds: new Set(), nonces: new Set() };
  const result = verifyRecoveryAuthorization(authorization, {
    expectedOperation: operation,
    pinnedCustodians: custodians.roster,
    previous,
    nextCheckpoint,
    pinnedWitnesses: witnesses.roster,
    consumed,
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  });
  assert.equal(result.recovered, true);
  assert.equal(result.checkpoint.sequence, 9);

  const oneCustodianSet = createSignerSet("simulated-custodian", "recovery-custodian");
  const underQuorum = issueRecoveryAuthorization(oneCustodianSet, operation, {
    signers: oneCustodianSet.members.slice(0, 1)
  });
  assert.throws(() => verifyRecoveryAuthorization(underQuorum, {
    expectedOperation: operation,
    pinnedCustodians: oneCustodianSet.roster,
    previous,
    nextCheckpoint,
    pinnedWitnesses: witnesses.roster,
    consumed: { recoveryIds: new Set(), nonces: new Set() },
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }), /quorum not met/i);

  const colludingCustodians = createSignerSet("simulated-custodian", "recovery-custodian");
  const conflictingWitnesses = createSignerSet(
    "simulated-witness",
    "checkpoint-witness",
    3,
    previous
  );
  const conflictingDigest = sha256("simulated-emergency-root-replacement");
  const conflictingOperation = makeRecoveryOperation(
    previous,
    `SHA256:${"f".repeat(64)}`,
    conflictingDigest
  );
  const colludingAuthorization = issueRecoveryAuthorization(
    colludingCustodians,
    conflictingOperation,
    { signers: colludingCustodians.members.slice(0, 2) }
  );
  const conflictingCheckpoint = issueCheckpoint(conflictingWitnesses, previous, {
    signers: conflictingWitnesses.members.slice(0, 2),
    registryDigest: conflictingDigest
  });
  assert.equal(verifyRecoveryAuthorization(colludingAuthorization, {
    expectedOperation: conflictingOperation,
    pinnedCustodians: colludingCustodians.roster,
    previous,
    nextCheckpoint: conflictingCheckpoint,
    pinnedWitnesses: conflictingWitnesses.roster,
    consumed: { recoveryIds: new Set(), nonces: new Set() },
    now: Date.parse("2030-01-01T00:01:00.000Z"),
    maxAgeMs: 60_000
  }).recovered, true);
});

test("recovery binds old and new roots, prior checkpoint, expiry, and one-use nonce", () => {
  const previous = { sequence: 8, digest: sha256("retained-checkpoint-8") };
  const witnesses = createSignerSet("simulated-witness", "checkpoint-witness", 3, previous);
  const custodians = createSignerSet("simulated-custodian", "recovery-custodian");
  const operation = makeRecoveryOperation(
    previous,
    `SHA256:${"e".repeat(64)}`,
    sha256("replacement-root-registry-at-sequence-9")
  );
  const authorization = issueRecoveryAuthorization(custodians, operation, {
    signers: custodians.members.slice(0, 2)
  });
  const nextCheckpoint = issueCheckpoint(witnesses, previous, {
    signers: witnesses.members,
    registryDigest: operation.newRegistryDigest
  });
  const now = Date.parse("2030-01-01T00:01:00.000Z");
  const consumed = { recoveryIds: new Set(), nonces: new Set() };
  const options = {
    expectedOperation: operation,
    pinnedCustodians: custodians.roster,
    previous,
    nextCheckpoint,
    pinnedWitnesses: witnesses.roster,
    consumed,
    now,
    maxAgeMs: 60_000
  };
  assert.equal(verifyRecoveryAuthorization(authorization, options).recovered, true);
  assert.throws(() => verifyRecoveryAuthorization(authorization, options), /already been consumed/i);

  const reset = { ...nextCheckpoint, body: { ...nextCheckpoint.body, sequence: 1 } };
  assert.throws(() => verifyRecoveryAuthorization(
    issueRecoveryAuthorization(custodians, operation, {
      signers: custodians.members.slice(0, 2)
    }),
    { ...options, consumed: { recoveryIds: new Set(), nonces: new Set() }, nextCheckpoint: reset }
  ), /next monotonic value/i);

  const changedOperation = { ...operation, replacementRootFingerprint: `SHA256:${"f".repeat(64)}` };
  assert.throws(() => verifyRecoveryAuthorization(
    issueRecoveryAuthorization(custodians, operation, {
      signers: custodians.members.slice(0, 2)
    }),
    {
      ...options,
      consumed: { recoveryIds: new Set(), nonces: new Set() },
      expectedOperation: changedOperation
    }
  ), /different operation/i);

  const expired = issueRecoveryAuthorization(custodians, operation, {
    signers: custodians.members.slice(0, 2),
    issuedAt: "2030-01-01T00:00:00.000Z",
    expiresAt: "2030-01-01T00:00:01.000Z"
  });
  assert.throws(() => verifyRecoveryAuthorization(expired, {
    ...options,
    consumed: { recoveryIds: new Set(), nonces: new Set() },
    now: Date.parse("2030-01-01T00:00:02.000Z")
  }), /stale or expired/i);
});
