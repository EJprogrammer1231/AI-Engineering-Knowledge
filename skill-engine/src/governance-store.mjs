import { createHash } from "node:crypto";
import {
  link,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  rmdir,
  unlink
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  repositoryRoot,
  validateJsonSchema
} from "./skill-package.mjs";
import {
  validateApprovalRecord,
  validateReleaseManifest
} from "./governance.mjs";

const STORE_VERSION = "1.0.0";
const STORE_DIRECTORY = path.join("skill-engine", "governance", "v1");
const schemaDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "schema");
const RECORD_TYPES = Object.freeze({
  request: { directory: "requests", idKey: "requestId", prefix: "req-" },
  approval: { directory: "approvals", idKey: "approvalId", prefix: "apr-" },
  release: { directory: "releases", idKey: "releaseId", prefix: "rel-" },
  event: { directory: "events", idKey: "eventId", prefix: "evt-" }
});

function hash(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function validIsoUtc(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
    return false;
  }
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString() === (value.includes(".") ? value : value.replace("Z", ".000Z"));
}

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}

function recordEnvelope(type, record) {
  const spec = RECORD_TYPES[type];
  if (!spec) throw new Error(`Unknown governance record type: ${type}`);
  const recordId = record?.[spec.idKey];
  if (typeof recordId !== "string" || !recordId.startsWith(spec.prefix)) {
    throw new Error(`Invalid ${type} record ID.`);
  }
  const signedPayload = {
    storeVersion: STORE_VERSION,
    recordType: type,
    recordId,
    record
  };
  return {
    ...signedPayload,
    recordSha256: hash(canonicalJson(signedPayload))
  };
}

function safeStoreRoot(root) {
  const resolvedRoot = path.resolve(root || repositoryRoot);
  return path.join(resolvedRoot, STORE_DIRECTORY);
}

async function ensureRegularDirectory(directory, create) {
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw new Error(`Governance storage path must be a regular directory: ${directory}`);
    }
  } catch (error) {
    if (error.code !== "ENOENT" || !create) {
      if (error.code === "ENOENT") return false;
      throw error;
    }
    try {
      await mkdir(directory);
    } catch (mkdirError) {
      if (mkdirError.code !== "EEXIST") throw mkdirError;
      const info = await lstat(directory);
      if (!info.isDirectory() || info.isSymbolicLink()) {
        throw new Error(`Governance storage path must be a regular directory: ${directory}`);
      }
    }
  }
  return true;
}

async function ensureDirectoryChain(root, directory, create = true) {
  if (!await ensureRegularDirectory(root, false)) {
    throw new Error(`Governance repository root does not exist: ${root}`);
  }
  const relative = path.relative(root, directory);
  let current = root;
  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);
    const exists = await ensureRegularDirectory(current, create);
    if (!exists) return false;
  }
  return true;
}

async function readJsonFile(filePath) {
  const info = await lstat(filePath);
  if (!info.isFile() || info.isSymbolicLink()) {
    throw new Error(`Governance record must be a regular file: ${filePath}`);
  }
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`Corrupted governance JSON at ${filePath}: ${error.message}`);
    }
    throw error;
  }
}

async function validateRecord(type, record) {
  const schemaPath = {
    request: "approval-request.v1.schema.json",
    approval: "approval-record.v2.schema.json",
    release: "release-manifest.v1.schema.json",
    event: "governance-event.v1.schema.json"
  }[type];
  const schema = JSON.parse(await readFile(path.join(schemaDirectory, schemaPath), "utf8"));
  const errors = validateJsonSchema(record, schema).map((message) => ({
    code: "INVALID_RECORD_SCHEMA",
    message
  }));
  if (type === "approval") errors.push(...validateApprovalRecord(record));
  if (type === "release") errors.push(...validateReleaseManifest(record));
  if (type === "request" && !validIsoUtc(record?.requestedAt)) {
    errors.push({ code: "INVALID_REQUEST_TIMESTAMP", message: "requestedAt must be a valid ISO UTC timestamp." });
  }
  if (type === "event" && !validIsoUtc(record?.occurredAt)) {
    errors.push({ code: "INVALID_EVENT_TIMESTAMP", message: "occurredAt must be a valid ISO UTC timestamp." });
  }
  return errors;
}

async function decodeEnvelope(filePath, type, filename, root) {
  const envelope = await readJsonFile(filePath);
  const spec = RECORD_TYPES[type];
  if (envelope.storeVersion !== STORE_VERSION ||
      envelope.recordType !== type ||
      typeof envelope.recordId !== "string" ||
      `${envelope.recordId}.json` !== filename ||
      envelope.record?.[spec.idKey] !== envelope.recordId) {
    throw new Error(`Governance record envelope mismatch: ${filePath}`);
  }
  const { recordSha256, ...signedPayload } = envelope;
  if (!/^[a-f0-9]{64}$/.test(recordSha256 || "") ||
      hash(canonicalJson(signedPayload)) !== recordSha256) {
    throw new Error(`Governance record integrity check failed: ${filePath}`);
  }
  const validationErrors = await validateRecord(type, envelope.record);
  if (validationErrors.length) {
    throw new Error(`Invalid ${type} record ${envelope.recordId}: ${validationErrors.map((entry) => entry.message).join("; ")}`);
  }
  return {
    type,
    id: envelope.recordId,
    record: envelope.record,
    recordSha256,
    path: path.relative(path.resolve(root), filePath).replaceAll("\\", "/")
  };
}

export async function listGovernanceRecords({ root = repositoryRoot, type } = {}) {
  const storeRoot = safeStoreRoot(root);
  const types = type ? [type] : Object.keys(RECORD_TYPES);
  const records = [];
  for (const recordType of types) {
    const spec = RECORD_TYPES[recordType];
    if (!spec) throw new Error(`Unknown governance record type: ${recordType}`);
    const directory = path.join(storeRoot, spec.directory);
    if (!await ensureDirectoryChain(path.resolve(root || repositoryRoot), directory, false)) continue;
    const entries = await readdir(directory, { withFileTypes: true });
    const filenames = entries.map((entry) => entry.name).sort();
    for (const filename of filenames) {
      if (!filename.endsWith(".json")) {
        throw new Error(`Unexpected item in governance record directory: ${path.join(directory, filename)}`);
      }
      const entry = entries.find((candidate) => candidate.name === filename);
      if (!entry.isFile() || entry.isSymbolicLink()) {
        throw new Error(`Unsafe governance record entry: ${path.join(directory, filename)}`);
      }
      records.push(await decodeEnvelope(path.join(directory, filename), recordType, filename, root || repositoryRoot));
    }
  }
  return records.sort((left, right) =>
    left.type.localeCompare(right.type) || left.id.localeCompare(right.id)
  );
}

export async function createApprovalRequest({ root = repositoryRoot, request }) {
  const validationErrors = await validateRecord("request", request);
  if (request?.requestedScope === "host-limited" &&
      (!Array.isArray(request.requestedTargetAgents) || request.requestedTargetAgents.length === 0)) {
    validationErrors.push({ message: "Host-limited requests must name at least one target agent." });
  }
  if (request?.requestedScope === "project-local" &&
      (typeof request.projectReference !== "string" || !request.projectReference.trim())) {
    validationErrors.push({ message: "Project-local requests must include projectReference." });
  }
  if (validationErrors.length) {
    throw new Error(`Invalid approval request: ${validationErrors.map((entry) => entry.message).join("; ")}`);
  }
  const storeRoot = safeStoreRoot(root);
  const targetDirectory = path.join(storeRoot, RECORD_TYPES.request.directory);
  await ensureDirectoryChain(path.resolve(root || repositoryRoot), targetDirectory);
  const envelope = recordEnvelope("request", request);
  const target = path.join(targetDirectory, `${request.requestId}.json`);
  const stagingDirectory = await mkdtemp(path.join(targetDirectory, ".record-stage-"));
  const stagingPath = path.join(stagingDirectory, `${request.requestId}.json`);

  try {
    const handle = await open(stagingPath, "wx");
    try {
      await handle.writeFile(`${JSON.stringify(envelope, null, 2)}\n`, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await link(stagingPath, target);
    } catch (error) {
      if (error.code === "EEXIST") throw new Error(`Duplicate approval request ID: ${request.requestId}`);
      throw new Error(`Atomic governance record creation failed: ${error.message}`);
    }
  } finally {
    await unlink(stagingPath).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    await rmdir(stagingDirectory);
  }
  return decodeEnvelope(target, "request", `${request.requestId}.json`, root || repositoryRoot);
}

export async function validateStoredApproval(record, options = {}) {
  return validateApprovalRecord(record, options);
}

export async function validateStoredRelease(record, options = {}) {
  return validateReleaseManifest(record, options);
}

export function governanceStorePath(root = repositoryRoot) {
  return safeStoreRoot(root);
}
