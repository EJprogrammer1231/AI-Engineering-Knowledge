import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
export const skillEngineRoot = path.resolve(moduleDirectory, "..");
export const repositoryRoot = path.resolve(skillEngineRoot, "..");
export const metadataSchemaPath = path.join(skillEngineRoot, "schema", "skill-metadata.v1.schema.json");
const ENGINE_METADATA_FILES = new Set(["skill.json", ".skill-engine-managed.json"]);

export function canonicalTextBytes(content) {
  const text = content.toString("utf8").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  return Buffer.from(text, "utf8");
}

const STANDARD_FRONTMATTER_FIELDS = new Set([
  "name",
  "description",
  "license",
  "compatibility",
  "metadata",
  "allowed-tools"
]);

function issue(code, message) {
  return { code, message };
}

function parseScalar(value, lineNumber, errors) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed !== "string") throw new Error("Expected a string.");
      return parsed;
    } catch (error) {
      errors.push(issue("INVALID_FRONTMATTER_SCALAR", `Line ${lineNumber}: ${error.message}`));
      return null;
    }
  }
  if (trimmed.startsWith("'")) {
    if (!trimmed.endsWith("'") || trimmed.length < 2) {
      errors.push(issue("INVALID_FRONTMATTER_SCALAR", `Line ${lineNumber}: unclosed single-quoted string.`));
      return null;
    }
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  if (trimmed === "null" || trimmed === "~" || trimmed.startsWith("[") || trimmed.startsWith("{")) {
    errors.push(issue("UNSUPPORTED_FRONTMATTER_VALUE", `Line ${lineNumber}: only plain string values are supported.`));
    return null;
  }
  return trimmed;
}

export function parseSkillFrontmatter(markdown) {
  const source = markdown.replace(/^\uFEFF/, "");
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) {
    return {
      present: false,
      valid: false,
      values: {},
      errors: [issue("MISSING_FRONTMATTER", "SKILL.md must start with YAML frontmatter delimited by --- lines.")],
      nonPortableFields: []
    };
  }

  const values = {};
  const errors = [];
  const nonPortableFields = [];
  let nestedField = null;
  const lines = match[1].split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const lineNumber = index + 2;
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (line.includes("\t")) {
      errors.push(issue("INVALID_FRONTMATTER_INDENTATION", `Line ${lineNumber}: tabs are not supported for indentation.`));
      continue;
    }

    const indentation = line.length - line.trimStart().length;
    const content = line.trimStart();
    const separator = content.indexOf(":");
    if (separator <= 0) {
      errors.push(issue("INVALID_FRONTMATTER_LINE", `Line ${lineNumber}: expected a key followed by a colon.`));
      continue;
    }

    const key = content.slice(0, separator).trim();
    const rawValue = content.slice(separator + 1);
    if (indentation === 0) {
      nestedField = null;
      if (Object.hasOwn(values, key)) {
        errors.push(issue("DUPLICATE_FRONTMATTER_KEY", `Line ${lineNumber}: duplicate key "${key}".`));
        continue;
      }
      if (key === "metadata" && !rawValue.trim()) {
        values.metadata = {};
        nestedField = "metadata";
        continue;
      }
      values[key] = parseScalar(rawValue, lineNumber, errors);
      if (!STANDARD_FRONTMATTER_FIELDS.has(key)) nonPortableFields.push(key);
      if (key === "allowed-tools") nonPortableFields.push(key);
      continue;
    }

    if (indentation !== 2 || nestedField !== "metadata") {
      errors.push(issue("UNSUPPORTED_FRONTMATTER_NESTING", `Line ${lineNumber}: only two-space metadata key/value entries are supported.`));
      continue;
    }
    if (Object.hasOwn(values.metadata, key)) {
      errors.push(issue("DUPLICATE_FRONTMATTER_KEY", `Line ${lineNumber}: duplicate metadata key "${key}".`));
      continue;
    }
    values.metadata[key] = parseScalar(rawValue, lineNumber, errors);
  }

  if (values.metadata && (typeof values.metadata !== "object" || Array.isArray(values.metadata))) {
    errors.push(issue("INVALID_FRONTMATTER_METADATA", "The metadata field must be a mapping of string values."));
  } else if (values.metadata) {
    for (const [key, value] of Object.entries(values.metadata)) {
      if (typeof value !== "string") {
        errors.push(issue("INVALID_FRONTMATTER_METADATA", `Metadata value "${key}" must be a string.`));
      }
    }
  }

  if (typeof values.name !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.name) || values.name.length > 64) {
    errors.push(issue("INVALID_SKILL_NAME", "Frontmatter name must be 1-64 lowercase letters, digits, or single-separated hyphens."));
  }
  if (typeof values.description !== "string" || !values.description.trim() || values.description.length > 1024) {
    errors.push(issue("INVALID_SKILL_DESCRIPTION", "Frontmatter description must be a non-empty string of at most 1024 characters."));
  }

  return {
    present: true,
    valid: errors.length === 0,
    values,
    errors,
    nonPortableFields: [...new Set(nonPortableFields)].sort()
  };
}

function resolveSchemaReference(schema, reference) {
  if (!reference.startsWith("#/")) return null;
  return reference.slice(2).split("/").reduce((value, part) => {
    const key = part.replaceAll("~1", "/").replaceAll("~0", "~");
    return value?.[key];
  }, schema);
}

function sameJsonValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function validateJsonSchema(value, schema, location = "$", rootSchema = schema) {
  const errors = [];
  if (schema.$ref) {
    const referenced = resolveSchemaReference(rootSchema, schema.$ref);
    if (!referenced) return [`${location}: unsupported schema reference ${schema.$ref}.`];
    errors.push(...validateJsonSchema(value, referenced, location, rootSchema));
  }

  if (schema.const !== undefined && !sameJsonValue(value, schema.const)) {
    errors.push(`${location}: must equal ${JSON.stringify(schema.const)}.`);
  }
  if (schema.enum && !schema.enum.some((candidate) => sameJsonValue(candidate, value))) {
    errors.push(`${location}: must be one of ${schema.enum.map((entry) => JSON.stringify(entry)).join(", ")}.`);
  }

  if (schema.type === "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      errors.push(`${location}: must be an object.`);
      return errors;
    }
    for (const requiredKey of schema.required || []) {
      if (!Object.hasOwn(value, requiredKey)) errors.push(`${location}.${requiredKey}: is required.`);
    }
    if (schema.additionalProperties === false && schema.properties) {
      for (const key of Object.keys(value)) {
        if (!Object.hasOwn(schema.properties, key)) errors.push(`${location}.${key}: is not allowed.`);
      }
    }
    for (const [key, propertySchema] of Object.entries(schema.properties || {})) {
      if (Object.hasOwn(value, key)) {
        errors.push(...validateJsonSchema(value[key], propertySchema, `${location}.${key}`, rootSchema));
      }
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value)) {
      errors.push(`${location}: must be an array.`);
      return errors;
    }
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${location}: must contain at least ${schema.minItems} item(s).`);
    }
    if (schema.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) {
      errors.push(`${location}: items must be unique.`);
    }
    if (schema.items) {
      value.forEach((item, index) => errors.push(...validateJsonSchema(item, schema.items, `${location}[${index}]`, rootSchema)));
    }
  } else if (schema.type === "string") {
    if (typeof value !== "string") {
      errors.push(`${location}: must be a string.`);
      return errors;
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${location}: must contain at least ${schema.minLength} character(s).`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${location}: must contain at most ${schema.maxLength} character(s).`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${location}: does not match ${schema.pattern}.`);
    }
  } else if (schema.type === "boolean" && typeof value !== "boolean") {
    errors.push(`${location}: must be a boolean.`);
  }
  return errors;
}

export function validateApprovalSemantics(metadata) {
  const approval = metadata?.approval;
  if (!approval || typeof approval !== "object") return [];
  const errors = [];
  const hosts = Array.isArray(approval.approvedHosts) ? approval.approvedHosts : [];

  if (approval.status === "approved" && !approval.record) {
    errors.push("$.approval.record: is required for approved skills.");
  }
  if (approval.scope === "host-limited" && hosts.length === 0) {
    errors.push("$.approval.approvedHosts: host-limited approval must name at least one approved host.");
  }
  if (approval.scope !== "host-limited" && hosts.length > 0) {
    errors.push("$.approval.approvedHosts: only host-limited approval may name approved hosts.");
  }
  if (approval.status !== "approved" && hosts.length > 0) {
    errors.push("$.approval.approvedHosts: unapproved skills cannot declare approved hosts.");
  }
  if (metadata.lifecycleStatus === "released" && approval.status !== "approved") {
    errors.push("$.lifecycleStatus: released skills must have approved status.");
  }
  return errors;
}

export function validateSkillMetadata(metadata, schema) {
  return [
    ...validateJsonSchema(metadata, schema),
    ...validateApprovalSemantics(metadata)
  ];
}

export function resolveWithinRoot(root, relativePath) {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    throw new Error("A non-empty relative path is required.");
  }
  if (path.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath) ||
      /^[A-Za-z]:/.test(relativePath) || relativePath.startsWith("\\\\")) {
    throw new Error("Absolute, drive-qualified, and UNC paths are not allowed.");
  }
  const parts = relativePath.split(/[\\/]/);
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Empty, dot, and traversal path segments are not allowed.");
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, ...parts);
  const relative = path.relative(resolvedRoot, resolved);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("The requested path must remain below the selected root.");
  }
  return resolved;
}

async function listRegularFiles(directory, relative = "") {
  const info = await lstat(directory);
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error(`Skill directory is not a regular directory: ${directory}`);
  }
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const childRelative = relative ? `${relative}/${entry.name}` : entry.name;
    const childPath = path.join(directory, entry.name);
    const childInfo = await lstat(childPath);
    if (childInfo.isSymbolicLink()) throw new Error(`Symbolic links are not allowed inside skill packages: ${childRelative}`);
    if (childInfo.isDirectory()) {
      files.push(...await listRegularFiles(childPath, childRelative));
    } else if (childInfo.isFile()) {
      files.push({ absolutePath: childPath, relativePath: childRelative.replaceAll("\\", "/") });
    } else {
      throw new Error(`Unsupported filesystem entry in skill package: ${childRelative}`);
    }
  }
  return files.sort((left, right) =>
    left.relativePath < right.relativePath ? -1 : left.relativePath > right.relativePath ? 1 : 0
  );
}

export async function listSkillContentFiles(skillDirectory) {
  const files = await listRegularFiles(skillDirectory);
  return files.filter((file) => !ENGINE_METADATA_FILES.has(file.relativePath));
}

export async function computeSkillContentHash(skillDirectory) {
  const files = await listSkillContentFiles(skillDirectory);
  const hash = createHash("sha256");
  for (const file of files) {
    const name = Buffer.from(file.relativePath, "utf8");
    const content = canonicalTextBytes(await readFile(file.absolutePath));
    hash.update(String(name.byteLength));
    hash.update(":");
    hash.update(name);
    hash.update(String(content.byteLength));
    hash.update(":");
    hash.update(content);
  }
  return hash.digest("hex");
}

export async function loadMetadataSchema() {
  return JSON.parse(await readFile(metadataSchemaPath, "utf8"));
}

export async function resolveSkillDirectory(root, relativePath) {
  const resolvedRoot = path.resolve(root);
  const resolved = resolveWithinRoot(resolvedRoot, relativePath);
  const rootInfo = await lstat(resolvedRoot);
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
    throw new Error("Selected root must be a regular directory.");
  }
  const relative = path.relative(resolvedRoot, resolved);
  let current = resolvedRoot;
  for (const part of relative.split(path.sep)) {
    current = path.join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw new Error("Skill paths containing symbolic links are not allowed.");
    if (current !== resolved && !info.isDirectory()) throw new Error("Skill path parent components must be directories.");
  }
  return resolved;
}

async function readRegularFile(filePath, label) {
  const info = await lstat(filePath);
  if (info.isSymbolicLink() || !info.isFile()) {
    throw new Error(`${label} must be a regular file.`);
  }
  return readFile(filePath, "utf8");
}

export async function validateSkillDirectory(skillDirectory) {
  const errors = [];
  let directoryInfo;
  try {
    directoryInfo = await lstat(skillDirectory);
  } catch (error) {
    if (error.code === "ENOENT") {
      return { valid: false, errors: [issue("MISSING_SKILL_DIRECTORY", "Skill directory does not exist.")], warnings: [] };
    }
    throw error;
  }
  if (!directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) {
    return { valid: false, errors: [issue("UNSAFE_SKILL_DIRECTORY", "Skill path must be a regular directory, not a symlink.")], warnings: [] };
  }

  const skillFile = path.join(skillDirectory, "SKILL.md");
  let markdown;
  try {
    markdown = await readRegularFile(skillFile, "SKILL.md");
  } catch (error) {
    if (error.code === "ENOENT") {
      errors.push(issue("MISSING_SKILL_MD", "Skill directory must contain SKILL.md."));
      return { valid: false, errors, warnings: [] };
    }
    throw error;
  }

  const frontmatter = parseSkillFrontmatter(markdown);
  errors.push(...frontmatter.errors);
  if (frontmatter.values.name && frontmatter.values.name !== path.basename(skillDirectory)) {
    errors.push(issue("SKILL_NAME_DIRECTORY_MISMATCH", "Frontmatter name must match the skill directory name."));
  }
  if (frontmatter.nonPortableFields.length) {
    errors.push(issue(
      "NON_PORTABLE_FRONTMATTER",
      `Canonical skills cannot use host-specific or permission frontmatter: ${frontmatter.nonPortableFields.join(", ")}.`
    ));
  }

  const metadataFile = path.join(skillDirectory, "skill.json");
  let metadata;
  try {
    metadata = JSON.parse(await readRegularFile(metadataFile, "skill.json"));
  } catch (error) {
    if (error.code === "ENOENT") {
      errors.push(issue("MISSING_ENGINE_METADATA", "Skill directory must contain skill.json engine metadata."));
      return { valid: false, errors, warnings: [], frontmatter };
    }
    if (error instanceof SyntaxError) {
      errors.push(issue("INVALID_METADATA_JSON", `skill.json is not valid JSON: ${error.message}`));
      return { valid: false, errors, warnings: [], frontmatter };
    }
    throw error;
  }

  const schema = await loadMetadataSchema();
  for (const message of validateSkillMetadata(metadata, schema)) {
    errors.push(issue("INVALID_METADATA", message));
  }
  if (metadata.id !== frontmatter.values.name) {
    errors.push(issue("METADATA_ID_MISMATCH", "Metadata id must match SKILL.md frontmatter name."));
  }
  if (metadata.description !== frontmatter.values.description) {
    errors.push(issue("METADATA_DESCRIPTION_MISMATCH", "Metadata description must match SKILL.md frontmatter description."));
  }
  try {
    const actualHash = await computeSkillContentHash(skillDirectory);
    if (metadata.content?.sha256 !== actualHash) {
      errors.push(issue("CONTENT_HASH_MISMATCH", `Expected ${metadata.content?.sha256 || "(missing)"}, computed ${actualHash}.`));
    }
  } catch (error) {
    errors.push(issue("UNSAFE_SKILL_CONTENT", error.message));
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings: [],
    frontmatter,
    metadata
  };
}
