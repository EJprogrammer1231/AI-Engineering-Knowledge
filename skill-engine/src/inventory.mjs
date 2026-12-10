import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { approvalRecordMembers, validateApprovalRecord } from "./approval-record.mjs";
import { normalizeRepositoryRelativePath } from "./repository-path.mjs";
import {
  computeSkillContentHash,
  loadMetadataSchema,
  parseSkillFrontmatter,
  resolveWithinRoot,
  validateSkillMetadata,
  validateSkillDirectory
} from "./skill-package.mjs";

const SKILL_METADATA_FILE = "skill.json";
const EXCLUDED_DIRECTORIES = new Set([
  ".git",
  ".knowledge-updater",
  ".ai-skills-brain",
  "node_modules",
  "dist",
  "build"
]);
const FIXTURE_DIRECTORY = "skill-engine/test/fixtures";
const DISCOVERY_ROOTS = [
  {
    path: ".agents/skills",
    hosts: ["codex"],
    evidence: "documented project discovery path for Codex"
  },
  {
    path: ".github/skills",
    hosts: ["copilot", "codex"],
    evidence: "documented Copilot project path; also read by the experimental VS Code Codex integration"
  },
  {
    path: ".claude/skills",
    hosts: ["claude", "copilot"],
    evidence: "documented Claude Code path and a documented Copilot project path"
  }
];

function isWithin(relativePath, directory) {
  return relativePath === directory || relativePath.startsWith(`${directory}/`);
}

async function inspectRootedPath(root, relativePath) {
  normalizeRepositoryRelativePath(relativePath);
  const absolutePath = resolveWithinRoot(root, relativePath);
  const resolvedRoot = path.resolve(root);
  const relative = path.relative(resolvedRoot, absolutePath);
  let current = resolvedRoot;
  const rootInfo = await lstat(resolvedRoot);
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
    throw new Error("Selected root is not a regular directory.");
  }
  const parts = relative.split(path.sep);
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw new Error(`${relativePath} contains a symbolic link.`);
    if (index < parts.length - 1 && !info.isDirectory()) {
      throw new Error(`${relativePath} has a non-directory parent.`);
    }
    if (index === parts.length - 1) return { absolutePath, info };
  }
  throw new Error(`${relativePath} does not resolve to a file or directory.`);
}

async function isRegularFileWithoutSymlinks(root, absolutePath) {
  const relative = path.relative(path.resolve(root), absolutePath);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return false;
  let current = path.resolve(root);
  try {
    const rootInfo = await lstat(current);
    if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) return false;
    const parts = relative.split(path.sep);
    for (let index = 0; index < parts.length; index += 1) {
      current = path.join(current, parts[index]);
      const info = await lstat(current);
      if (info.isSymbolicLink()) return false;
      if (index < parts.length - 1 && !info.isDirectory()) return false;
      if (index === parts.length - 1) return info.isFile();
    }
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
  return false;
}

async function readOptionalJson(root, relativePath) {
  let inspected;
  try {
    inspected = await inspectRootedPath(root, relativePath);
  } catch (error) {
    if (error.code === "ENOENT") return { value: null, error: null, present: false };
    return { value: null, error: error.message, present: true };
  }
  if (!inspected.info.isFile()) {
    return { value: null, error: `${relativePath} is not a regular file.`, present: true };
  }
  try {
    return { value: JSON.parse(await readFile(inspected.absolutePath, "utf8")), error: null, present: true };
  } catch (error) {
    return { value: null, error: `${relativePath}: ${error.message}`, present: true };
  }
}

async function discoverSkillFiles(root, relativeDirectory = "", results = [], warnings = []) {
  const absoluteDirectory = relativeDirectory ? path.join(root, ...relativeDirectory.split("/")) : root;
  let entries;
  try {
    entries = await readdir(absoluteDirectory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return { results, warnings };
    warnings.push({ code: "DIRECTORY_READ_FAILED", path: relativeDirectory || ".", message: error.message });
    return { results, warnings };
  }

  entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
  for (const entry of entries) {
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) {
      warnings.push({ code: "SYMLINK_SKIPPED", path: relativePath, message: "Inventory does not follow symbolic links." });
      continue;
    }
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRECTORIES.has(entry.name) || isWithin(relativePath, FIXTURE_DIRECTORY)) continue;
      await discoverSkillFiles(root, relativePath, results, warnings);
    } else if (entry.isFile() && entry.name === "SKILL.md") {
      results.push({ directory: path.posix.dirname(relativePath), skillFile: relativePath });
    }
  }
  return { results, warnings };
}

async function discoverMissingSkillFiles(root) {
  const missing = [];
  for (const discoveryRoot of DISCOVERY_ROOTS) {
    let inspectedRoot;
    try {
      inspectedRoot = await inspectRootedPath(root, discoveryRoot.path);
    } catch {
      continue;
    }
    const absoluteRoot = inspectedRoot.absolutePath;
    if (!inspectedRoot.info.isDirectory()) continue;
    let entries;
    try {
      entries = await readdir(absoluteRoot, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") continue;
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const directory = `${discoveryRoot.path}/${entry.name}`;
      const skillFile = path.join(absoluteRoot, entry.name, "SKILL.md");
      try {
        const info = await lstat(skillFile);
        if (info.isFile() && !info.isSymbolicLink()) continue;
      } catch (error) {
        if (error.code !== "ENOENT") continue;
      }
      missing.push({ directory, skillFile: `${directory}/SKILL.md` });
    }
  }
  return missing;
}

function findDiscoveryEvidence(directory) {
  const matchingRoot = DISCOVERY_ROOTS.find((entry) => isWithin(directory, entry.path));
  if (!matchingRoot) return { roots: [], potentiallyDiscoverableBy: [], evidence: [] };
  return {
    roots: [matchingRoot.path],
    potentiallyDiscoverableBy: matchingRoot.hosts,
    evidence: [matchingRoot.evidence]
  };
}

function isCodexOnlyApproval(approval) {
  return approval?.scope === "CODEX_COMPATIBLE_AGENTS_ONLY" ||
    (approval?.scope === "host-limited" &&
      Array.isArray(approval.approvedHosts) &&
      approval.approvedHosts.includes("codex") &&
      !approval.approvedHosts.includes("copilot"));
}

function selectApproval(metadataApproval, manifestRegisteredApproval, legacyApproval) {
  if (legacyApproval.recordError) return legacyApproval;
  return manifestRegisteredApproval ? legacyApproval : metadataApproval || legacyApproval;
}

function lookupLegacyApproval(skillFile, manifest, approvalRecords) {
  const approved = manifest?.approved_agent_skills || [];
  const copilotMirrors = manifest?.copilot_skill_mirrors || [];
  const codexOnly = manifest?.approved_codex_only_agent_skills || [];
  const baseline = manifest?.agent_skills || [];
  const candidates = manifest?.candidate_agent_skills || [];
  const manifestRegistered = approved.includes(skillFile) || copilotMirrors.includes(skillFile) ||
    codexOnly.includes(skillFile);
  let matchedApproval;
  for (const recordEntry of approvalRecords) {
    const { path: recordPath, value: record } = recordEntry;
    const members = approvalRecordMembers(record);
    const skill = members.find((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
      const canonicalFile = entry.canonical_skill_file || entry.skill_file ||
        (entry.directory ? `${entry.directory}/SKILL.md` : null);
      const mirrorDirectory = entry.copilot_mirror_path?.replace(/\/$/, "") ||
        (canonicalFile?.startsWith(".agents/skills/")
          ? `.github/skills/${path.posix.basename(path.posix.dirname(canonicalFile))}`
          : null);
      return canonicalFile === skillFile ||
        (mirrorDirectory && `${mirrorDirectory}/SKILL.md` === skillFile);
    });
    if (skill) {
      matchedApproval = { ...recordEntry, record, skill };
      break;
    }
  }
  const recordScope = matchedApproval?.skill.host_scope || matchedApproval?.record.approved_host_scope;
  const recordPath = matchedApproval?.path || null;
  const provenance = matchedApproval?.skill.provenance || null;
  const expectedScope = approved.includes(skillFile) || copilotMirrors.includes(skillFile)
    ? "CODEX_AND_GITHUB_COPILOT"
    : codexOnly.includes(skillFile) ? "CODEX_COMPATIBLE_AGENTS_ONLY" : null;
  const matchedRecordError = matchedApproval && (!matchedApproval.valid || matchedApproval.error)
    ? matchedApproval.error || `Approval record ${recordPath} failed validation.`
    : null;
  if (manifestRegistered && (!matchedApproval || matchedRecordError ||
      matchedApproval.skill.approval_status !== "APPROVED" || recordScope !== expectedScope)) {
    const recordError = matchedRecordError || (!matchedApproval
      ? `No valid registered approval record covers ${skillFile}.`
      : `Approval record ${recordPath} does not approve ${skillFile} with scope ${expectedScope}.`);
    return {
      status: "UNKNOWN",
      scope: "UNKNOWN",
      approvedHosts: [],
      record: recordPath,
      provenance,
      source: "registered approval record unavailable or invalid",
      recordError
    };
  }
  if (matchedApproval && matchedRecordError) {
    return {
      status: "UNKNOWN",
      scope: "UNKNOWN",
      approvedHosts: [],
      record: recordPath,
      provenance,
      source: "registered approval record unavailable or invalid",
      recordError: matchedRecordError
    };
  }
  if (approved.includes(skillFile) || copilotMirrors.includes(skillFile) ||
      recordScope === "CODEX_AND_GITHUB_COPILOT") {
    return {
      status: matchedApproval?.skill.approval_status || "APPROVED",
      scope: "CODEX_AND_GITHUB_COPILOT",
      approvedHosts: ["codex", "copilot"],
      record: recordPath || "MANIFEST.json:approved_agent_skills",
      provenance,
      source: matchedApproval ? "registered owner approval record" : "approved Agent Skill manifest path"
    };
  }
  if (codexOnly.includes(skillFile) || recordScope === "CODEX_COMPATIBLE_AGENTS_ONLY") {
    return {
      status: matchedApproval?.skill.approval_status || "APPROVED",
      scope: "CODEX_COMPATIBLE_AGENTS_ONLY",
      approvedHosts: ["codex"],
      record: recordPath || "MANIFEST.json:approved_codex_only_agent_skills",
      provenance,
      source: matchedApproval ? "registered owner approval record" : "approved Codex-only manifest path"
    };
  }
  if (baseline.includes(skillFile)) {
    return {
      status: "APPROVED_BASELINE",
      scope: "BASELINE",
      approvedHosts: [],
      record: "MANIFEST.json:agent_skills",
      provenance: null,
      source: "existing baseline skill manifest"
    };
  }
  if (candidates.includes(skillFile)) {
    return {
      status: "CANDIDATE",
      scope: "NOT_APPROVED",
      approvedHosts: [],
      record: "MANIFEST.json:candidate_agent_skills",
      provenance: null,
      source: "existing candidate manifest"
    };
  }
  if (manifestRegistered) {
    return {
      status: "UNKNOWN",
      scope: "UNKNOWN",
      approvedHosts: [],
      record: null,
      provenance: null,
      source: "registered approval record unavailable or invalid",
      recordError: `No valid registered approval record covers ${skillFile}.`
    };
  }
  return {
    status: "UNKNOWN",
    scope: "UNKNOWN",
    approvedHosts: [],
    record: null,
    provenance: null,
    source: null
  };
}

async function provenanceReferenceStatus(root, skillDirectory, provenance) {
  if (!provenance) return { present: false, references: [], valid: false };
  const references = [];
  const values = [];
  if (typeof provenance === "string") values.push(provenance);
  else {
    if (typeof provenance.record === "string") values.push(provenance.record);
    if (Array.isArray(provenance.sources)) values.push(...provenance.sources);
  }

  for (const value of values) {
    if (/^(?:https?:|doi:|fixture:)/i.test(value)) {
      references.push({ value, status: "external-or-descriptive" });
      continue;
    }
    if (!/^(?:\.{1,2}[\\/])/.test(value) && !/\.(?:md|markdown|json|txt|ya?ml)(?:$|[?#])/i.test(value)) {
      references.push({ value, status: "descriptive" });
      continue;
    }
    const candidates = [path.resolve(skillDirectory, value), path.resolve(root, value)];
    let status = "not-found";
    for (const candidate of candidates) {
      const relative = path.relative(root, candidate);
      if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) continue;
      try {
        if (await isRegularFileWithoutSymlinks(root, candidate)) {
          status = "present";
          break;
        }
      } catch {
        status = "unreadable";
      }
    }
    references.push({ value, status });
  }
  return {
    present: values.length > 0,
    references,
    valid: values.length > 0 && references.every((reference) => reference.status !== "not-found" && reference.status !== "unreadable")
  };
}

async function inventoryOneSkill(root, candidate, manifest, approvalRecords) {
  const directoryPath = path.join(root, ...candidate.directory.split("/"));
  const markdownPath = path.join(root, ...candidate.skillFile.split("/"));
  let markdown = "";
  let frontmatter = { present: false, valid: false, values: {}, errors: [] };
  try {
    const markdownInfo = await lstat(markdownPath);
    if (markdownInfo.isSymbolicLink() || !markdownInfo.isFile()) {
      throw new Error("SKILL.md is not a regular file.");
    }
    markdown = await readFile(markdownPath, "utf8");
    frontmatter = parseSkillFrontmatter(markdown);
  } catch (error) {
    frontmatter.errors.push({ code: "SKILL_MD_READ_FAILED", message: error.message });
  }

  let validation;
  try {
    validation = await validateSkillDirectory(directoryPath);
  } catch (error) {
    validation = {
      valid: false,
      errors: [{ code: "SKILL_VALIDATION_FAILED", message: error.message }]
    };
  }
  const legacyApproval = lookupLegacyApproval(candidate.skillFile, manifest, approvalRecords);
  const metadataResult = await readOptionalJson(root, `${candidate.directory}/${SKILL_METADATA_FILE}`);
  const metadata = metadataResult.value;
  if (metadataResult.error) {
    validation.errors.push({
      code: metadataResult.error.includes("Unexpected") || metadataResult.error.includes("JSON")
        ? "INVALID_METADATA_JSON"
        : "METADATA_READ_FAILED",
      message: metadataResult.error
    });
  }

  const provenance = metadata?.provenance ||
    (frontmatter.values.metadata?.provenance ? frontmatter.values.metadata.provenance : null) ||
    legacyApproval.provenance;
  const provenanceStatus = await provenanceReferenceStatus(root, directoryPath, provenance);
  const discovery = findDiscoveryEvidence(candidate.directory);
  const manifestRegisteredApproval = (manifest?.approved_agent_skills || []).includes(candidate.skillFile) ||
    (manifest?.copilot_skill_mirrors || []).includes(candidate.skillFile) ||
    (manifest?.approved_codex_only_agent_skills || []).includes(candidate.skillFile);
  const approval = selectApproval(metadata?.approval, manifestRegisteredApproval, legacyApproval);
  const skillName = frontmatter.values.name || path.posix.basename(candidate.directory);
  const contentHash = await computeSkillContentHash(directoryPath).catch((error) => {
    validation.errors.push({ code: "CONTENT_HASH_FAILED", message: error.message });
    return null;
  });
  const metadataPresent = metadataResult.present;
  const metadataValid = metadataPresent && validation.valid;
  const markdownValid = frontmatter.present &&
    frontmatter.valid &&
    frontmatter.values.name === path.posix.basename(candidate.directory);
  const ownerReviewReasons = [];
  if (!metadataPresent) ownerReviewReasons.push("MISSING_ENGINE_METADATA");
  else if (!metadataValid) ownerReviewReasons.push("INVALID_ENGINE_METADATA");
  if (!provenanceStatus.present || !provenanceStatus.valid) ownerReviewReasons.push("PROVENANCE_MISSING_OR_UNVERIFIED");
  if (isCodexOnlyApproval(approval) &&
      discovery.potentiallyDiscoverableBy.includes("copilot")) {
    ownerReviewReasons.push("COPILOT_DISCOVERY_MAY_EXCEED_APPROVAL_SCOPE");
  }
  if (approval.status === "UNKNOWN") ownerReviewReasons.push("APPROVAL_STATUS_UNKNOWN");
  if (legacyApproval.recordError) ownerReviewReasons.push("APPROVAL_RECORD_INVALID");
  if (validation.errors.some((entry) => entry.code === "CONTENT_HASH_MISMATCH")) {
    ownerReviewReasons.push("CONTENT_HASH_MISMATCH");
  }

  const compatibility = metadata?.compatibility || {
    copilot: {
      approval: legacyApproval.approvedHosts.includes("copilot") ? "approved" : "not-approved-or-unknown",
      declaration: "not-declared",
      tested: "not-tested"
    },
    codex: {
      approval: legacyApproval.approvedHosts.includes("codex")
        ? legacyApproval.status.toLowerCase()
        : "not-approved-or-unknown",
      declaration: "not-declared",
      tested: "not-tested"
    }
  };

  const issueMap = new Map(
    [...frontmatter.errors, ...validation.errors].map((entry) => [`${entry.code}:${entry.message}`, entry])
  );
  const issues = [...issueMap.values()];
  if (!metadataPresent) issues.push({ code: "MISSING_ENGINE_METADATA", message: "No canonical skill.json metadata file exists." });
  if (!provenanceStatus.present) issues.push({ code: "MISSING_PROVENANCE", message: "No provenance reference was found." });
  else if (!provenanceStatus.valid) issues.push({ code: "PROVENANCE_REFERENCE_UNVERIFIED", message: "At least one provenance reference could not be verified as a file or external/descriptive reference." });
  if (isCodexOnlyApproval(approval) &&
      discovery.potentiallyDiscoverableBy.includes("copilot")) {
    issues.push({
      code: "APPROVAL_DISCOVERY_SCOPE_OVERLAP",
      message: "The path may be discovered by Copilot, but the recorded approval is Codex-compatible-only."
    });
  }
  if (!discovery.roots.length) {
    issues.push({ code: "NONSTANDARD_DISCOVERY_LOCATION", message: "Skill is outside the recognized project skill roots." });
  }
  if (legacyApproval.recordError) {
    issues.push({ code: "APPROVAL_RECORD_INVALID", message: legacyApproval.recordError });
  }

  return {
    id: metadata?.id || skillName,
    directory: candidate.directory,
    skillFile: candidate.skillFile,
    skillMarkdown: {
      present: true,
      valid: markdownValid,
      name: frontmatter.values.name || null,
      description: frontmatter.values.description || null,
      nonPortableFields: frontmatter.nonPortableFields || []
    },
    metadata: {
      present: metadataPresent,
      valid: metadataPresent ? metadataValid : null,
      version: metadata?.version || null,
      errors: validation.errors
    },
    approval,
    provenance: {
      present: provenanceStatus.present,
      value: provenance,
      references: provenanceStatus.references,
      valid: provenanceStatus.valid
    },
    compatibility: {
      declared: compatibility,
      potentiallyDiscoverableBy: discovery.potentiallyDiscoverableBy,
      discoveryRoots: discovery.roots,
      discoveryEvidence: discovery.evidence
    },
    contentHash,
    duplicateSkillIds: [],
    issues,
    requiresOwnerReview: ownerReviewReasons.length > 0,
    ownerReviewReasons: [...new Set(ownerReviewReasons)]
  };
}

function findDuplicateDefinitions(skills, manifest) {
  const declaredMirrors = new Map();
  for (const sourceFile of manifest?.approved_agent_skills || []) {
    const skillName = path.posix.basename(path.posix.dirname(sourceFile));
    const mirrorFile = `.github/skills/${skillName}/SKILL.md`;
    if (manifest?.copilot_skill_mirrors?.includes(mirrorFile)) {
      declaredMirrors.set(skillName, [
        path.posix.dirname(sourceFile),
        path.posix.dirname(mirrorFile)
      ].sort());
    }
  }
  const grouped = new Map();
  for (const skill of skills) {
    if (!grouped.has(skill.id)) grouped.set(skill.id, []);
    grouped.get(skill.id).push(skill);
  }

  const duplicateIds = [];
  const conflictingDefinitions = [];
  const potentialHostDiscoveryConflicts = [];
  for (const [id, entries] of grouped) {
    if (entries.length > 1) {
      const definitions = entries.map((entry) => ({
        directory: entry.directory,
        contentHash: entry.contentHash
      }));
      const expectedMirrorDirectories = declaredMirrors.get(id);
      const isIdenticalApprovedMirrorPair = entries.length === 2 &&
        expectedMirrorDirectories &&
        JSON.stringify(entries.map((entry) => entry.directory).sort()) === JSON.stringify(expectedMirrorDirectories) &&
        new Set(definitions.map((entry) => entry.contentHash)).size === 1;
      if (isIdenticalApprovedMirrorPair) continue;
      duplicateIds.push({ id, definitions });
      if (new Set(definitions.map((entry) => entry.contentHash)).size > 1) {
        conflictingDefinitions.push({ id, definitions });
      }
      for (const entry of entries) {
        entry.duplicateSkillIds = entries.map((other) => other.directory).filter((directory) => directory !== entry.directory);
        entry.requiresOwnerReview = true;
        entry.ownerReviewReasons.push("DUPLICATE_SKILL_ID");
      }
    }
  }

  for (const skill of skills) {
    const potentialHosts = skill.compatibility.potentiallyDiscoverableBy;
    if (potentialHosts.length > 1) {
      const unapproved = potentialHosts.filter((host) => {
        const approval = skill.approval;
        if (Array.isArray(approval.approvedHosts)) return !approval.approvedHosts.includes(host);
        return approval.scope === "CODEX_COMPATIBLE_AGENTS_ONLY" && host !== "codex";
      });
      if (unapproved.length) {
        potentialHostDiscoveryConflicts.push({
          id: skill.id,
          directory: skill.directory,
          discoveryRoots: skill.compatibility.discoveryRoots,
          potentiallyDiscoverableBy: potentialHosts,
          unapprovedPotentialHosts: unapproved
        });
      }
    }
  }

  return { duplicateIds, conflictingDefinitions, potentialHostDiscoveryConflicts };
}

export async function inventorySkills(root) {
  const resolvedRoot = path.resolve(root);
  const rootInfo = await lstat(resolvedRoot);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
    throw new Error("Inventory root must be a regular directory.");
  }

  const manifestResult = await readOptionalJson(resolvedRoot, "MANIFEST.json");
  const manifest = manifestResult.value;
  const approvalRecordPaths = manifest?.approved_agent_skills_records?.length
    ? manifest.approved_agent_skills_records
    : ["06-audit/APPROVED-AGENT-SKILLS-20261206.json"];
  const approvalRecords = await Promise.all(approvalRecordPaths.map(async (recordPath) => {
    const loaded = await readOptionalJson(resolvedRoot, recordPath);
    const recordErrors = [];
    if (!loaded.present) recordErrors.push(`Approval record ${recordPath} is missing.`);
    if (loaded.error) recordErrors.push(loaded.error);
    else if (loaded.present) recordErrors.push(...validateApprovalRecord(loaded.value));
    return {
      path: recordPath,
      ...loaded,
      valid: recordErrors.length === 0,
      error: recordErrors.length ? recordErrors.join(" ") : null
    };
  }));
  const scan = await discoverSkillFiles(resolvedRoot);
  const candidates = [...scan.results];

  for (const missing of await discoverMissingSkillFiles(resolvedRoot)) {
    if (!candidates.some((candidate) => candidate.directory === missing.directory)) {
      candidates.push({ ...missing, missingSkillFile: true });
    }
  }
  candidates.sort((left, right) => left.directory < right.directory ? -1 : left.directory > right.directory ? 1 : 0);

  const skills = [];
  for (const candidate of candidates) {
    if (!candidate.missingSkillFile) {
      skills.push(await inventoryOneSkill(resolvedRoot, candidate, manifest, approvalRecords));
      continue;
    }
    const metadataResult = await readOptionalJson(resolvedRoot, `${candidate.directory}/${SKILL_METADATA_FILE}`);
    const metadata = metadataResult.value;
    const metadataErrors = [];
    if (metadataResult.error) {
      metadataErrors.push({ code: "METADATA_READ_FAILED", message: metadataResult.error });
    } else if (metadataResult.present) {
      for (const message of validateSkillMetadata(metadata, await loadMetadataSchema())) {
        metadataErrors.push({ code: "INVALID_METADATA", message });
      }
    } else {
      metadataErrors.push({ code: "MISSING_ENGINE_METADATA", message: "No canonical skill.json metadata file exists." });
    }
    const legacyApproval = lookupLegacyApproval(candidate.skillFile, manifest, approvalRecords);
    const manifestRegisteredApproval = (manifest?.approved_agent_skills || []).includes(candidate.skillFile) ||
      (manifest?.copilot_skill_mirrors || []).includes(candidate.skillFile) ||
      (manifest?.approved_codex_only_agent_skills || []).includes(candidate.skillFile);
    const approval = selectApproval(metadata?.approval, manifestRegisteredApproval, legacyApproval);
    const provenance = metadata?.provenance || legacyApproval.provenance;
    const provenanceStatus = await provenanceReferenceStatus(
      resolvedRoot,
      path.join(resolvedRoot, ...candidate.directory.split("/")),
      provenance
    );
    const discovery = findDiscoveryEvidence(candidate.directory);
    const ownerReviewReasons = ["MISSING_SKILL_MD"];
    if (!metadataResult.present) ownerReviewReasons.push("MISSING_ENGINE_METADATA");
    else if (metadataErrors.length) ownerReviewReasons.push("INVALID_ENGINE_METADATA");
    if (!provenanceStatus.present || !provenanceStatus.valid) ownerReviewReasons.push("PROVENANCE_MISSING_OR_UNVERIFIED");
    if (isCodexOnlyApproval(approval) && discovery.potentiallyDiscoverableBy.includes("copilot")) {
      ownerReviewReasons.push("COPILOT_DISCOVERY_MAY_EXCEED_APPROVAL_SCOPE");
    }
    if (approval.status === "UNKNOWN") ownerReviewReasons.push("APPROVAL_STATUS_UNKNOWN");
    if (legacyApproval.recordError) ownerReviewReasons.push("APPROVAL_RECORD_INVALID");
    const issues = [
      { code: "MISSING_SKILL_MD", message: "Skill directory is missing SKILL.md." },
      ...metadataErrors
    ];
    if (legacyApproval.recordError) {
      issues.push({ code: "APPROVAL_RECORD_INVALID", message: legacyApproval.recordError });
    }
    if (!provenanceStatus.present) {
      issues.push({ code: "MISSING_PROVENANCE", message: "No provenance reference was found." });
    } else if (!provenanceStatus.valid) {
      issues.push({ code: "PROVENANCE_REFERENCE_UNVERIFIED", message: "At least one provenance reference could not be verified as a file or external/descriptive reference." });
    }
    if (isCodexOnlyApproval(approval) && discovery.potentiallyDiscoverableBy.includes("copilot")) {
      issues.push({
        code: "APPROVAL_DISCOVERY_SCOPE_OVERLAP",
        message: "The path may be discovered by Copilot, but the recorded approval is Codex-compatible-only."
      });
    }
    skills.push({
      id: typeof metadata?.id === "string" ? metadata.id : path.posix.basename(candidate.directory),
      directory: candidate.directory,
      skillFile: candidate.skillFile,
      skillMarkdown: { present: false, valid: false, name: null, description: null, nonPortableFields: [] },
      metadata: {
        present: Boolean(metadataResult.present),
        valid: Boolean(metadataResult.present) && metadataErrors.length === 0,
        version: typeof metadata?.version === "string" ? metadata.version : null,
        errors: metadataErrors,
        contentHashVerified: false
      },
      approval,
      provenance: {
        present: provenanceStatus.present,
        value: provenance,
        references: provenanceStatus.references,
        valid: provenanceStatus.valid
      },
      compatibility: {
        declared: metadata?.compatibility || null,
        ...discovery
      },
      contentHash: null,
      duplicateSkillIds: [],
      issues,
      requiresOwnerReview: true,
      ownerReviewReasons: [...new Set(ownerReviewReasons)]
    });
  }

  const duplicateResults = findDuplicateDefinitions(skills, manifest);
  const skillsRequiringOwnerReview = skills
    .filter((skill) => skill.requiresOwnerReview)
    .map((skill) => ({
      id: skill.id,
      directory: skill.directory,
      reasons: [...new Set(skill.ownerReviewReasons)].sort()
    }));

  return {
    schemaVersion: "1.0.0",
    mode: "read-only",
    skillCount: skills.length,
    validSkillMarkdownCount: skills.filter((skill) => skill.skillMarkdown.valid).length,
    metadataPresentCount: skills.filter((skill) => skill.metadata.present).length,
    metadataValidCount: skills.filter((skill) => skill.metadata.valid === true).length,
    duplicateIds: duplicateResults.duplicateIds,
    conflictingDefinitions: duplicateResults.conflictingDefinitions,
    potentialHostDiscoveryConflicts: duplicateResults.potentialHostDiscoveryConflicts,
    skillsRequiringOwnerReview,
    scanWarnings: scan.warnings,
    manifestErrors: [
      ...(manifestResult.error ? [manifestResult.error] : []),
      ...approvalRecords.filter((entry) => entry.error).map((entry) => entry.error)
    ],
    skills
  };
}
