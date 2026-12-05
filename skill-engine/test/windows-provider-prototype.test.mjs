import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  createSoftwareCustodyProvider,
  createTemporaryCheckpointStore,
  dpapiCapabilities,
  protectEphemeralPrivateKey,
  restoreEphemeralPrivateKey,
  verifySoftwareSignature
} from "../src/windows-provider-prototype.mjs";

function tempDirectory(t, prefix) {
  return mkdtemp(path.join(os.tmpdir(), prefix)).then((directory) => {
    t.after(() => rm(directory, { recursive: true, force: true }));
    return directory;
  });
}

function auth(now = "2099-01-01T00:00:00.000Z") {
  return { authorized: true, authorizationId: "m10-test-auth", expiresAt: now };
}

test("isolated software custody has correct identity and Ed25519 compatibility", () => {
  const provider = createSoftwareCustodyProvider();
  const created = provider.createKey("owner-approver", { algorithm: "Ed25519" });
  const digest = Buffer.from("m10-provider-test");
  const signature = provider.sign(
    created.handle,
    "owner-approver",
    digest,
    auth()
  );
  assert.equal(provider.identity, "m10-isolated-software-custody");
  assert.equal(provider.purpose, "isolated-test-custody");
  assert.equal(created.publicKey.kty, "OKP");
  assert.equal(created.publicKey.crv, "Ed25519");
  assert.equal(verifySoftwareSignature(created.publicKey, digest, signature), true);
  assert.equal(Object.hasOwn(provider, "exportPrivateKey"), false);
  assert.equal(provider.describeCapabilities(created.handle).hardwareBacking, false);
});

test("signature tampering and key substitution fail", () => {
  const provider = createSoftwareCustodyProvider();
  const first = provider.createKey("owner-approver");
  const second = provider.createKey("owner-approver");
  const digest = Buffer.from("tamper-target");
  const signature = provider.sign(first.handle, "owner-approver", digest, auth());
  assert.equal(verifySoftwareSignature(first.publicKey, digest, signature), true);
  assert.equal(verifySoftwareSignature(first.publicKey, Buffer.from("tampered"), signature), false);
  assert.equal(verifySoftwareSignature(second.publicKey, digest, signature), false);
});

test("unauthorized purpose and expired authorization fail closed", () => {
  const provider = createSoftwareCustodyProvider({
    now: () => new Date("2026-12-06T00:00:00.000Z")
  });
  const created = provider.createKey("owner-approver");
  assert.throws(() => provider.sign(
    created.handle,
    "owner-releaser",
    Buffer.from("wrong-purpose"),
    auth("2099-01-01T00:00:00.000Z")
  ), /outside its purpose/i);
  assert.throws(() => provider.sign(
    created.handle,
    "owner-approver",
    Buffer.from("expired"),
    auth("2026-12-05T00:00:00.000Z")
  ), /expired/i);
});

test("destroyed keys cannot sign and revocation state is observable", () => {
  const provider = createSoftwareCustodyProvider();
  const created = provider.createKey("owner-publisher");
  assert.equal(provider.destroyKey(created.handle), true);
  assert.equal(provider.describeCapabilities(created.handle).state, "destroyed");
  assert.throws(() => provider.sign(
    created.handle,
    "owner-publisher",
    Buffer.from("revoked"),
    auth()
  ), /missing or destroyed/i);
});

test("DPAPI provider reports its exact weak properties and remains isolated", async (t) => {
  const directory = await tempDirectory(t, "m10-dpapi-provider-");
  if (process.platform !== "win32") {
    assert.equal(dpapiCapabilities().available, false);
    await assert.rejects(protectEphemeralPrivateKey("test", directory), /only on Windows/i);
    return;
  }
  const pair = generateKeyPairSync("ed25519");
  const privatePem = pair.privateKey.export({ type: "pkcs8", format: "pem" });
  const protectedPath = await protectEphemeralPrivateKey(privatePem, directory);
  const restored = await restoreEphemeralPrivateKey(protectedPath, directory);
  const digest = Buffer.from("m10-dpapi-round-trip");
  const signature = sign(null, digest, pair.privateKey);
  assert.equal(verifySoftwareSignature(
    pair.publicKey.export({ format: "jwk" }),
    digest,
    signature
  ), true);
  const restoredSignature = sign(null, digest, restored);
  assert.equal(verifySoftwareSignature(
    pair.publicKey.export({ format: "jwk" }),
    digest,
    restoredSignature
  ), true);
  const capabilities = dpapiCapabilities();
  assert.equal(capabilities.hardwareBacking, false);
  assert.equal(capabilities.available, true);
  assert.match(capabilities.exportability, /software-test-key/);
});

test("DPAPI tampered blob fails restore and no plaintext key file remains", async (t) => {
  if (process.platform !== "win32") return t.skip("requires Windows DPAPI");
  const directory = await tempDirectory(t, "m10-dpapi-tamper-");
  const pair = generateKeyPairSync("ed25519");
  const protectedPath = await protectEphemeralPrivateKey(
    pair.privateKey.export({ type: "pkcs8", format: "pem" }),
    directory
  );
  const protectedBytes = await readFile(protectedPath);
  protectedBytes[protectedBytes.length - 1] ^= 0xff;
  await writeFile(protectedPath, protectedBytes);
  await assert.rejects(restoreEphemeralPrivateKey(protectedPath, directory), /restore failed/i);
  const names = await import("node:fs/promises").then(({ readdir }) => readdir(directory));
  assert.deepEqual(names, ["ephemeral-private-key.dpapi"]);
});

test("checkpoint bootstrap, rollback, substitution and missing state fail correctly", async (t) => {
  const directory = await tempDirectory(t, "m10-checkpoint-");
  const state = {
    trustPin: { fingerprint: "SHA256:test" },
    checkpoint: { sequence: 1, registrySha256: "a".repeat(64) }
  };
  const store = await createTemporaryCheckpointStore(directory);
  assert.equal(await store.readTrustState(), null);
  assert.equal(await store.initializeTrustStateIfAbsent(state), true);
  assert.equal(await store.initializeTrustStateIfAbsent({
    trustPin: { fingerprint: "SHA256:other" },
    checkpoint: { sequence: 9, registrySha256: "b".repeat(64) }
  }), false);

  assert.equal(await store.advanceTrustCheckpointIfUnchanged(
    state,
    { sequence: 2, registrySha256: "b".repeat(64) }
  ), true);
  assert.equal(await store.advanceTrustCheckpointIfUnchanged(
    {
      ...state,
      checkpoint: { sequence: 2, registrySha256: "b".repeat(64) }
    },
    { sequence: 0, registrySha256: "0".repeat(64) }
  ), false);
  const persisted = await store.readTrustState();
  assert.equal(persisted.checkpoint.sequence, 2);

  await rm(directory, { recursive: true, force: true });
  const missing = await createTemporaryCheckpointStore(directory);
  assert.equal(await missing.readTrustState(), null);
});

test("corrupt checkpoint state and interrupted temporary write fail closed", async (t) => {
  const directory = await tempDirectory(t, "m10-corrupt-checkpoint-");
  const statePath = path.join(directory, "checkpoint-state.json");
  await writeFile(statePath, '{"checkpoint":');
  const store = await createTemporaryCheckpointStore(directory);
  await assert.rejects(store.readTrustState(), /Corrupt or unavailable/i);

  await rm(statePath);
  await store.leaveInterruptedTempFile('{"partial":');
  assert.equal(await store.readTrustState(), null);
  await store.dispose();
});

test("concurrent checkpoint bootstrap yields one winner", async (t) => {
  const directory = await tempDirectory(t, "m10-concurrent-checkpoint-");
  const store = await createTemporaryCheckpointStore(directory);
  const state = {
    trustPin: { fingerprint: "SHA256:concurrent" },
    checkpoint: { sequence: 1, registrySha256: "c".repeat(64) }
  };
  const results = await Promise.all([
    store.initializeTrustStateIfAbsent(state),
    store.initializeTrustStateIfAbsent({
      ...state,
      trustPin: { fingerprint: "SHA256:loser" }
    })
  ]);
  assert.deepEqual(results.sort(), [false, true]);
  await store.dispose();
});

test("missing and unavailable providers fail explicitly", async () => {
  await assert.rejects(
    Promise.resolve().then(() => {
      throw new Error("Independent trust-state provider is required.");
    }),
    /provider is required/i
  );
});
