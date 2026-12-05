import {
  base64UrlDecode,
  deriveFingerprint,
  deriveKeyId,
  rfc8785,
  sha256,
  validateRegistry,
  verifyRegistry
} from "./trust-registry.mjs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function exactKeys(value, expected) {
  return value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === expected.length &&
    expected.every((key) => Object.hasOwn(value, key));
}

function validateTrustPin(trustPin) {
  assert(exactKeys(trustPin, ["algorithm", "keyId", "fingerprint", "publicKey"]),
    "Trust pin has missing or unknown fields.");
  assert(trustPin.algorithm === "Ed25519", "Trust pin algorithm must be Ed25519.");
  const publicKey = base64UrlDecode(trustPin.publicKey, 32);
  assert(trustPin.keyId === deriveKeyId(publicKey), "Trust pin key ID mismatch.");
  assert(trustPin.fingerprint === deriveFingerprint(publicKey), "Trust pin fingerprint mismatch.");
}

function validateCheckpoint(checkpoint) {
  assert(exactKeys(checkpoint, ["sequence", "registrySha256"]),
    "Independent trust checkpoint is missing or malformed.");
  assert(Number.isSafeInteger(checkpoint.sequence) && checkpoint.sequence >= 1,
    "Independent trust checkpoint sequence must be positive.");
  assert(typeof checkpoint.registrySha256 === "string" &&
    /^[a-f0-9]{64}$/.test(checkpoint.registrySha256),
  "Independent trust checkpoint digest is invalid.");
}

function validateTrustState(state) {
  assert(exactKeys(state, ["trustPin", "checkpoint"]),
    "Independent trust state is missing or malformed.");
  validateTrustPin(state.trustPin);
  validateCheckpoint(state.checkpoint);
}

function requireActivePinnedRoot(registry, trustPin) {
  const rootKey = registry.keys.find((key) => key.keyId === trustPin.keyId);
  assert(rootKey && rootKey.role === "trust-root" && rootKey.status === "active" &&
    rootKey.publicKey === trustPin.publicKey,
  "Trust bootstrap and recovery require the pinned active trust root.");
}

function digestRegistry(registry) {
  return sha256(Buffer.from(rfc8785(registry), "utf8"));
}

function requireProvider(provider, methods) {
  assert(provider && typeof provider === "object" &&
    methods.every((method) => typeof provider[method] === "function"),
  `An independent trust-state provider implementing ${methods.join(", ")} is required.`);
}

async function confirmFingerprint(ownerConfirmation, fingerprint) {
  assert(ownerConfirmation && typeof ownerConfirmation.confirmTrustRootFingerprint === "function",
    "An independent owner fingerprint-confirmation provider is required.");
  const confirmedFingerprint = await ownerConfirmation.confirmTrustRootFingerprint({ fingerprint });
  assert(confirmedFingerprint === fingerprint,
    "Trust-root fingerprint was not independently confirmed.");
}

function sameTrustState(left, right) {
  return rfc8785(left) === rfc8785(right);
}

export function verifyRegistryHistoryFromCheckpoint(registries, trustPin, checkpoint) {
  validateTrustPin(trustPin);
  validateCheckpoint(checkpoint);
  assert(Array.isArray(registries) && registries.length > 0,
    "Registry evidence is required.");

  let sequence = checkpoint.sequence;
  let registrySha256 = checkpoint.registrySha256;
  let sawCheckpointRegistry = false;
  for (const registry of registries) {
    validateRegistry(registry);
    verifyRegistry(registry, trustPin, { minimumSequence: checkpoint.sequence });
    requireActivePinnedRoot(registry, trustPin);
    const digest = digestRegistry(registry);
    if (!sawCheckpointRegistry && registry.sequence === checkpoint.sequence) {
      assert(digest === checkpoint.registrySha256,
        "Registry content differs from the independently retained checkpoint.");
      sawCheckpointRegistry = true;
      continue;
    }
    assert(registry.sequence === sequence + 1,
      "Registry sequence is missing or inconsistent with the independent checkpoint.");
    assert(registry.previousRegistrySha256 === registrySha256,
      "Registry predecessor does not match the independent checkpoint or prior registry.");
    sequence = registry.sequence;
    registrySha256 = digest;
    sawCheckpointRegistry = true;
  }
  return { sequence, registrySha256 };
}

export async function bootstrapTrustRoot({
  registry,
  trustPin,
  ownerConfirmation,
  trustStateProvider
}) {
  requireProvider(trustStateProvider, [
    "readTrustState",
    "initializeTrustStateIfAbsent"
  ]);
  validateTrustPin(trustPin);
  validateRegistry(registry);
  assert(registry.sequence === 1 && !Object.hasOwn(registry, "previousRegistrySha256"),
    "Trust-root bootstrap requires a genesis registry.");
  verifyRegistry(registry, trustPin, { minimumSequence: 1 });
  requireActivePinnedRoot(registry, trustPin);
  await confirmFingerprint(ownerConfirmation, trustPin.fingerprint);
  assert(await trustStateProvider.readTrustState() === null,
    "Trust is already established; root replacement requires explicit recovery authorization.");

  const state = {
    trustPin,
    checkpoint: {
      sequence: registry.sequence,
      registrySha256: digestRegistry(registry)
    }
  };
  assert(await trustStateProvider.initializeTrustStateIfAbsent(state) === true,
    "Trust bootstrap could not atomically establish the trust anchor and checkpoint.");
  const persisted = await trustStateProvider.readTrustState();
  validateTrustState(persisted);
  assert(sameTrustState(persisted, state),
    "Trust bootstrap provider did not persist the requested trust state.");
  return {
    status: "bootstrapped",
    fingerprint: trustPin.fingerprint,
    sequence: registry.sequence
  };
}

export async function recoverTrustRoot({
  registry,
  replacementTrustPin,
  ownerConfirmation,
  trustStateProvider
}) {
  requireProvider(trustStateProvider, [
    "readTrustState",
    "replaceTrustStateIfUnchanged"
  ]);
  const currentState = await trustStateProvider.readTrustState();
  assert(currentState !== null, "Trust recovery requires an existing independent trust state.");
  validateTrustState(currentState);
  validateTrustPin(replacementTrustPin);
  assert(replacementTrustPin.fingerprint !== currentState.trustPin.fingerprint,
    "Trust recovery replacement must use a different trust root.");
  assert(ownerConfirmation && typeof ownerConfirmation.authorizeTrustRootRecovery === "function",
    "Explicit owner trust-recovery authorization is required.");
  const authorization = await ownerConfirmation.authorizeTrustRootRecovery({
    currentFingerprint: currentState.trustPin.fingerprint,
    replacementFingerprint: replacementTrustPin.fingerprint,
    checkpoint: currentState.checkpoint
  });
  const authorizationFields = [
    "authorized",
    "authorizationId",
    "currentFingerprint",
    "replacementFingerprint",
    "checkpointSequence",
    "checkpointSha256"
  ];
  assert(exactKeys(authorization, authorizationFields) &&
    authorization.authorized === true &&
    typeof authorization.authorizationId === "string" &&
    authorization.authorizationId.length > 0 &&
    authorization.currentFingerprint === currentState.trustPin.fingerprint &&
    authorization.replacementFingerprint === replacementTrustPin.fingerprint &&
    authorization.checkpointSequence === currentState.checkpoint.sequence &&
    authorization.checkpointSha256 === currentState.checkpoint.registrySha256,
  "Trust-recovery authorization is missing, invalid, or bound to different state.");
  await confirmFingerprint(ownerConfirmation, replacementTrustPin.fingerprint);

  validateRegistry(registry);
  assert(registry.sequence === currentState.checkpoint.sequence + 1 &&
    registry.previousRegistrySha256 === currentState.checkpoint.registrySha256,
  "Trust recovery must continue the independently retained registry sequence and digest.");
  verifyRegistry(registry, replacementTrustPin, {
    minimumSequence: currentState.checkpoint.sequence + 1
  });
  requireActivePinnedRoot(registry, replacementTrustPin);
  const nextState = {
    trustPin: replacementTrustPin,
    checkpoint: {
      sequence: registry.sequence,
      registrySha256: digestRegistry(registry)
    }
  };
  assert(await trustStateProvider.replaceTrustStateIfUnchanged(currentState, nextState) === true,
    "Trust recovery was not atomically committed against the expected prior state.");
  const persisted = await trustStateProvider.readTrustState();
  validateTrustState(persisted);
  assert(sameTrustState(persisted, nextState),
    "Trust-recovery provider did not persist the requested state.");
  return {
    status: "recovered",
    previousFingerprint: currentState.trustPin.fingerprint,
    fingerprint: replacementTrustPin.fingerprint,
    sequence: registry.sequence
  };
}

export async function verifyRegistryWithIndependentState({ registries, trustStateProvider }) {
  requireProvider(trustStateProvider, [
    "readTrustState",
    "advanceTrustCheckpointIfUnchanged"
  ]);
  const state = await trustStateProvider.readTrustState();
  assert(state !== null, "Independent owner trust anchor and rollback checkpoint are required.");
  validateTrustState(state);
  const nextCheckpoint = verifyRegistryHistoryFromCheckpoint(
    registries,
    state.trustPin,
    state.checkpoint
  );
  if (nextCheckpoint.sequence > state.checkpoint.sequence) {
    assert(await trustStateProvider.advanceTrustCheckpointIfUnchanged(
      state,
      nextCheckpoint
    ) === true, "Independent trust checkpoint update failed or raced.");
  }
  return {
    valid: true,
    fingerprint: state.trustPin.fingerprint,
    sequence: nextCheckpoint.sequence,
    registrySha256: nextCheckpoint.registrySha256
  };
}
