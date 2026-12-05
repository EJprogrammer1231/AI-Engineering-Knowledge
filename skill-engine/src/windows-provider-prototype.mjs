import { spawnSync } from "node:child_process";
import {
  createPrivateKey,
  generateKeyPairSync,
  sign,
  verify
} from "node:crypto";
import { mkdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const TEST_PROVIDER_ID = "m10-isolated-software-custody";
const TEST_DPAPI_PROVIDER_ID = "m10-isolated-dpapi-current-user";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function createSoftwareCustodyProvider(options = {}) {
  const handles = new Map();
  const now = options.now ?? (() => new Date());

  return {
    identity: TEST_PROVIDER_ID,
    purpose: "isolated-test-custody",

    createKey(purpose, policy = {}) {
      assert(["owner-approver", "owner-releaser", "owner-publisher", "test-only"].includes(purpose),
        "Unsupported test custody purpose.");
      assert(policy.algorithm === undefined || policy.algorithm === "Ed25519",
        "Unsupported test custody algorithm.");
      const pair = generateKeyPairSync("ed25519");
      const handle = `m10-${purpose}-${cryptoRandomId()}`;
      const publicJwk = pair.publicKey.export({ format: "jwk" });
      handles.set(handle, { purpose, privateKey: pair.privateKey, publicJwk, destroyed: false });
      return { handle, publicKey: publicJwk };
    },

    getPublicKey(handle) {
      const entry = handles.get(handle);
      assert(entry && !entry.destroyed, "Test custody key handle is missing or destroyed.");
      return entry.publicJwk;
    },

    sign(handle, purpose, exactDigest, authEvidence = {}) {
      const entry = handles.get(handle);
      assert(entry && !entry.destroyed, "Test custody key handle is missing or destroyed.");
      assert(entry.purpose === purpose, "Test custody key was used outside its purpose.");
      assert(Buffer.isBuffer(exactDigest), "Test custody exactDigest must be bytes.");
      assert(authEvidence.authorized === true &&
        typeof authEvidence.authorizationId === "string" &&
        authEvidence.authorizationId.length > 0 &&
        typeof authEvidence.expiresAt === "string",
        "Test operation authorization is missing.");
      const expiresAt = Date.parse(authEvidence.expiresAt);
      assert(Number.isFinite(expiresAt) && expiresAt > now().getTime(),
        "Test operation authorization is expired.");
      return sign(null, exactDigest, entry.privateKey);
    },

    destroyKey(handle) {
      const entry = handles.get(handle);
      assert(entry, "Test custody key handle is missing.");
      entry.destroyed = true;
      return true;
    },

    describeCapabilities(handle) {
      const entry = handles.get(handle);
      assert(entry, "Test custody key handle is missing.");
      return {
        identity: TEST_PROVIDER_ID,
        algorithm: "Ed25519",
        exportability: "exportable-in-process-software-key",
        hardwareBacking: false,
        userAuthentication: false,
        recovery: "none",
        state: entry.destroyed ? "destroyed" : "active"
      };
    }
  };
}

function cryptoRandomId() {
  return `${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function verifySoftwareSignature(publicJwk, digest, signature) {
  const publicKey = {
    kty: "OKP",
    crv: "Ed25519",
    x: publicJwk.x
  };
  return verify(
    null,
    Buffer.isBuffer(digest) ? digest : Buffer.from(digest),
    { key: publicKey, format: "jwk" },
    Buffer.isBuffer(signature) ? signature : Buffer.from(signature)
  );
}

export function dpapiCapabilities() {
  return {
    identity: TEST_DPAPI_PROVIDER_ID,
    algorithm: "DPAPI-wrapped-PKCS8-Ed25519",
    exportability: "plaintext-private-key-generated-as-software-test-key; DPAPI-protected blob is exportable but profile-bound",
    hardwareBacking: false,
    userAuthentication: "Windows profile credential boundary; no operation-bound owner confirmation",
    recovery: "dependent on profile/machine recovery; not tested",
    available: process.platform === "win32"
  };
}

function encodedPowerShell(script) {
  return Buffer.from(script, "utf16le").toString("base64");
}

export async function protectEphemeralPrivateKey(privateKeyPem, directory) {
  assert(process.platform === "win32", "DPAPI protection is available only on Windows.");
  assert(typeof privateKeyPem === "string" && privateKeyPem.length > 0,
    "Ephemeral private-key PEM is required.");
  await mkdir(directory, { recursive: true });
  const plainPath = path.join(directory, "ephemeral-private-key.pem");
  const protectedPath = path.join(directory, "ephemeral-private-key.dpapi");
  await writeFile(plainPath, privateKeyPem, { encoding: "utf8", mode: 0o600 });
  const script = [
    "$ErrorActionPreference='Stop'",
    "$inputPath=$env:M10_PROVIDER_INPUT",
    "$outputPath=$env:M10_PROVIDER_OUTPUT",
    "Add-Type -AssemblyName System.Security",
    "$bytes=[IO.File]::ReadAllBytes($inputPath)",
    "$protected=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)",
    "[IO.File]::WriteAllBytes($outputPath,$protected)"
  ].join("; ");
  try {
    const result = spawnSync("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      encodedPowerShell(script)
    ], {
      encoding: "utf8",
      windowsHide: true,
      env: {
        ...process.env,
        M10_PROVIDER_INPUT: plainPath,
        M10_PROVIDER_OUTPUT: protectedPath
      }
    });
    assert(result.status === 0, `DPAPI protection failed: ${result.stderr || "unknown error"}`);
  } finally {
    await unlink(plainPath).catch(() => {});
  }
  return protectedPath;
}

export async function restoreEphemeralPrivateKey(protectedPath, directory) {
  assert(process.platform === "win32", "DPAPI restore is available only on Windows.");
  await mkdir(directory, { recursive: true });
  const plainPath = path.join(directory, "restored-private-key.pem");
  const script = [
    "$ErrorActionPreference='Stop'",
    "$inputPath=$env:M10_PROVIDER_INPUT",
    "$outputPath=$env:M10_PROVIDER_OUTPUT",
    "Add-Type -AssemblyName System.Security",
    "$protected=[IO.File]::ReadAllBytes($inputPath)",
    "$plain=[Security.Cryptography.ProtectedData]::Unprotect($protected,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)",
    "[IO.File]::WriteAllBytes($outputPath,$plain)"
  ].join("; ");
  try {
    const result = spawnSync("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      encodedPowerShell(script)
    ], {
      encoding: "utf8",
      windowsHide: true,
      env: {
        ...process.env,
        M10_PROVIDER_INPUT: protectedPath,
        M10_PROVIDER_OUTPUT: plainPath
      }
    });
    assert(result.status === 0, `DPAPI restore failed: ${result.stderr || "unknown error"}`);
    const pem = await readFile(plainPath, "utf8");
    return createPrivateKey(pem);
  } finally {
    await unlink(plainPath).catch(() => {});
  }
}

export async function createTemporaryCheckpointStore(directory, initialState = null) {
  await mkdir(directory, { recursive: true });
  const statePath = path.join(directory, "checkpoint-state.json");
  const tempPath = path.join(directory, "checkpoint-state.json.tmp");
  let operationQueue = Promise.resolve();
  function serialized(operation) {
    const result = operationQueue.then(operation, operation);
    operationQueue = result.catch(() => {});
    return result;
  }
  async function readState() {
    try {
      return JSON.parse(await readFile(statePath, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw new Error(`Corrupt or unavailable checkpoint state: ${error.message}`);
    }
  }
  async function writeAtomic(next) {
    await writeFile(tempPath, JSON.stringify(next), { encoding: "utf8", mode: 0o600 });
    await rename(tempPath, statePath);
  }
  if (initialState) await writeAtomic(initialState);
  return {
    async readTrustState() {
      return readState();
    },
    async initializeTrustStateIfAbsent(next) {
      return serialized(async () => {
        if (await readState()) return false;
        await writeAtomic(next);
        return true;
      });
    },
    async replaceTrustStateIfUnchanged(expected, next) {
      return serialized(async () => {
        const state = await readState();
        if (JSON.stringify(state) !== JSON.stringify(expected)) return false;
        if (!next?.checkpoint ||
            !Number.isSafeInteger(next.checkpoint.sequence) ||
            next.checkpoint.sequence !== expected.checkpoint.sequence + 1) {
          return false;
        }
        await writeAtomic(next);
        return true;
      });
    },
    async advanceTrustCheckpointIfUnchanged(expected, next) {
      return serialized(async () => {
        const state = await readState();
        if (JSON.stringify(state) !== JSON.stringify(expected)) return false;
        if (!next || !Number.isSafeInteger(next.sequence) ||
            next.sequence !== state.checkpoint.sequence + 1) {
          return false;
        }
        await writeAtomic({ ...state, checkpoint: next });
        return true;
      });
    },
    async leaveInterruptedTempFile(contents) {
      await writeFile(tempPath, contents, { encoding: "utf8", mode: 0o600 });
    },
    async dispose() {
      await rm(directory, { recursive: true, force: true });
    }
  };
}
