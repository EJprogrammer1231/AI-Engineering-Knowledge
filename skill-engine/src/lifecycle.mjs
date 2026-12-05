import { createHash } from "node:crypto";

export const M14_LIFECYCLE_STATES = Object.freeze([
  "DISCOVER",
  "PROPOSE",
  "VALIDATE",
  "SIMULATE_OWNER_APPROVAL",
  "PREPARE_DISTRIBUTION",
  "VERIFY_ACTUAL_COPILOT_DISCOVERY",
  "DETECT_NEW_VERSION",
  "PREPARE_UPDATE",
  "VERIFY_ROLLBACK_PLAN"
]);

export function sha256Text(value) {
  if (typeof value !== "string") throw new Error("SHA-256 input must be text.");
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function issue(code, message) {
  return { code, message };
}

function compareVersions(left, right) {
  const pattern = /^(\d+)\.(\d+)\.(\d+)$/;
  const leftMatch = pattern.exec(left);
  const rightMatch = pattern.exec(right);
  if (!leftMatch || !rightMatch) return null;
  for (let index = 1; index <= 3; index += 1) {
    const difference = Number(leftMatch[index]) - Number(rightMatch[index]);
    if (difference !== 0) return difference < 0 ? -1 : 1;
  }
  return 0;
}

export function discoverCandidate(input) {
  if (!input || typeof input !== "object") throw new Error("A discovery source object is required.");
  const required = ["id", "title", "purpose", "source", "provenance", "targetAgents"];
  for (const field of required) {
    if (field === "targetAgents") {
      if (!Array.isArray(input[field]) || input[field].length === 0) throw new Error("targetAgents must be non-empty.");
    } else if (typeof input[field] !== "string" || !input[field].trim()) {
      throw new Error(`${field} is required.`);
    }
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.id)) throw new Error("Candidate ID is invalid.");

  return {
    candidateId: input.id,
    title: input.title,
    purpose: input.purpose,
    source: input.source,
    provenance: input.provenance,
    evidenceReferences: Array.isArray(input.evidenceReferences) ? [...input.evidenceReferences] : [],
    reusableEngineeringValue: input.reusableEngineeringValue || "",
    targetAgents: [...new Set(input.targetAgents)],
    potentialDuplication: input.potentialDuplication || [],
    securityAndPrivacyConcerns: input.securityAndPrivacyConcerns || [],
    confidence: input.confidence || "unresolved",
    unresolvedQuestions: input.unresolvedQuestions || [],
    lifecycleState: "discovered",
    promotionStatus: "NOT_CANONICAL"
  };
}

export function prepareSkillProposal(candidate, options = {}) {
  if (!candidate || candidate.lifecycleState !== "discovered") {
    throw new Error("A discovered candidate is required.");
  }
  const version = options.version || "0.1.0";
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error("Proposal version must be semantic.");
  }
  const instructions = typeof options.instructions === "string" ? options.instructions : "";
  if (instructions.trim().length < 20) throw new Error("Proposal instructions must be actionable.");

  const metadata = {
    schemaVersion: "1.0.0",
    id: candidate.candidateId,
    version,
    description: candidate.purpose,
    provenance: {
      kind: "candidate",
      record: candidate.provenance,
      sources: candidate.evidenceReferences
    },
    approval: {
      status: "proposed",
      scope: "none",
      approvedHosts: []
    },
    compatibility: {
      copilot: { status: "not_tested", surfaces: ["proposal only"] },
      codex: { status: "not_tested", surfaces: ["proposal only"] }
    },
    requiredCapabilities: [],
    dependencies: [],
    riskClassification: options.riskClassification || "low",
    lifecycleStatus: "proposed"
  };
  const markdown = [
    "---",
    `name: ${candidate.candidateId}`,
    `description: ${candidate.purpose}`,
    "---",
    "",
    `# ${candidate.title}`,
    "",
    instructions.trim(),
    ""
  ].join("\n");

  return {
    proposalId: `proposal-${candidate.candidateId}-${version}`,
    candidateId: candidate.candidateId,
    version,
    lifecycleState: "proposed",
    promotionStatus: "SEPARATE_FROM_CANONICAL",
    markdown,
    metadata,
    contentHash: sha256Text(markdown),
    metadataHash: sha256Text(`${JSON.stringify(metadata)}\n`)
  };
}

export function validateSkillCandidate(proposal, options = {}) {
  if (!proposal) throw new Error("A proposal is required.");
  const errors = [];
  const frontmatter = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.test(proposal.markdown);
  if (!frontmatter) errors.push(issue("INVALID_SKILL_STRUCTURE", "Portable skill Markdown requires YAML frontmatter."));
  if (!proposal.markdown.includes("\n# ") || proposal.markdown.trim().length < 100) {
    errors.push(issue("INADEQUATE_INSTRUCTIONS", "The proposal lacks a clear heading and sufficient instructions."));
  }

  const combined = `${proposal.markdown}\n${JSON.stringify(proposal.metadata)}`;
  const secretPatterns = [
    /(?:api[_-]?key|password|secret|token)\s*[:=]\s*[^\s]{8}/i,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /AKIA[0-9A-Z]{16}/
  ];
  if (secretPatterns.some((pattern) => pattern.test(combined))) {
    errors.push(issue("SECRET_LIKE_MATERIAL", "Potential credential or secret material was detected."));
  }

  const unsafePatterns = [
    /\bcurl\b[^`]*\|\s*(?:ba)?sh\b/i,
    /\bInvoke-Expression\b/i,
    /\brm\s+-rf\s+[/"~]/i,
    /\bdisable[- ]security\b/i,
    /\bypass\s+(?:approval|authorization|owner)\b/i,
    /\bdownload\s+(?:and\s+)?(?:run|execute)\b/i
  ];
  if (unsafePatterns.some((pattern) => pattern.test(combined))) {
    errors.push(issue("UNSAFE_INSTRUCTIONS", "Suspicious privileged or automatic execution instructions were detected."));
  }

  if (!proposal.metadata.provenance?.record || !proposal.metadata.provenance.sources) {
    errors.push(issue("INVALID_PROVENANCE", "Proposal provenance and sources are required."));
  }
  if (proposal.metadata.lifecycleStatus !== "proposed" || proposal.metadata.approval.status !== "proposed") {
    errors.push(issue("PROMOTION_STATE", "A proposal must remain proposed and unapproved."));
  }

  const existing = Array.isArray(options.existingSkills) ? options.existingSkills : [];
  const duplicate = existing.find((skill) => skill.id === proposal.metadata.id);
  if (duplicate) {
    errors.push(issue("DUPLICATE_SKILL_ID", `Duplicate skill ID "${proposal.metadata.id}" is present at ${duplicate.directory || "an existing location"}.`));
  }
  const similarPurpose = existing.find((skill) =>
    typeof skill.description === "string" &&
    typeof proposal.metadata.description === "string" &&
    skill.description.toLowerCase() === proposal.metadata.description.toLowerCase()
  );
  if (similarPurpose) {
    errors.push(issue("SIMILAR_PURPOSE_CONFLICT", `Similar-purpose content is already present at ${similarPurpose.directory || "an existing location"}.`));
  }

  if (proposal.contentHash !== sha256Text(proposal.markdown)) {
    errors.push(issue("CONTENT_HASH_MISMATCH", "Proposal content hash is inconsistent."));
  }
  if (proposal.metadataHash !== sha256Text(`${JSON.stringify(proposal.metadata)}\n`)) {
    errors.push(issue("METADATA_HASH_MISMATCH", "Proposal metadata hash is inconsistent."));
  }
  return {
    valid: errors.length === 0,
    lifecycleState: errors.length === 0 ? "validated" : "proposed",
    promotionStatus: "NOT_CANONICAL",
    errors
  };
}

export function simulateOwnerApproval(proposal, decision) {
  if (!proposal) throw new Error("A proposal is required.");
  if (!decision || decision.decision !== "approve") {
    throw new Error("Only an explicit simulated approval decision is supported.");
  }
  if (!decision.simulatedOwnerIdentity || !decision.authorizationRef) {
    throw new Error("Simulated approval identity and reference are required.");
  }
  return {
    status: "NON_PRODUCTION",
    lifecycleState: "approved",
    simulationOnly: true,
    skillId: proposal.metadata.id,
    version: proposal.version,
    contentHash: proposal.contentHash,
    metadataHash: proposal.metadataHash,
    simulatedOwnerIdentity: decision.simulatedOwnerIdentity,
    authorizationRef: decision.authorizationRef,
    timestamp: decision.timestamp || new Date().toISOString()
  };
}

export function validateSimulatedApproval(proposal, approval) {
  if (!approval || approval.status !== "NON_PRODUCTION" || !approval.simulationOnly) {
    throw new Error("A non-production approval simulation is required.");
  }
  if (proposal.contentHash !== sha256Text(proposal.markdown)) {
    throw new Error("Simulated approval does not bind to this exact proposal content.");
  }
  if (proposal.metadataHash !== sha256Text(`${JSON.stringify(proposal.metadata)}\n`)) {
    throw new Error("Simulated approval does not bind to this exact proposal metadata.");
  }
  if (approval.skillId !== proposal.metadata.id ||
      approval.version !== proposal.version ||
      approval.contentHash !== proposal.contentHash ||
      approval.metadataHash !== proposal.metadataHash) {
    throw new Error("Simulated approval does not bind to this exact proposal.");
  }
  return { valid: true, status: "NON_PRODUCTION", exactBindingVerified: true };
}

export function prepareDistributionPackage(proposal, options = {}) {
  if (!proposal || !options.approval) throw new Error("Validated proposal and approval simulation are required.");
  validateSimulatedApproval(proposal, options.approval);
  return {
    mode: "temporary-distribution-dry-run",
    promotionStatus: "NOT_CANONICAL",
    sourceId: proposal.metadata.id,
    sourceVersion: proposal.version,
    sourceContentHash: proposal.contentHash,
    target: options.target || `.github/skills/${proposal.metadata.id}`,
    transformation: "none",
    existingTargetAction: "preserve-and-require-review",
    manifest: {
      schemaVersion: "1.0.0",
      simulationStatus: "NON_PRODUCTION",
      contentHash: proposal.contentHash,
      metadataHash: proposal.metadataHash
    }
  };
}

export function prepareUpdate(previous, next, options = {}) {
  if (!previous || !next) throw new Error("Previous and next skill states are required.");
  for (const field of ["id", "version", "contentHash", "metadataHash"]) {
    if (typeof previous[field] !== "string" || !previous[field]) throw new Error(`Previous ${field} is required.`);
    if (typeof next[field] !== "string" || !next[field]) throw new Error(`Next ${field} is required.`);
  }
  if (previous.id !== next.id) throw new Error("Update cannot substitute the skill ID.");

  const errors = [];
  const comparison = compareVersions(previous.version, next.version);
  if (comparison === null) errors.push(issue("INVALID_SEMVER", "Both versions must be valid semantic versions."));
  else if (comparison === 0) errors.push(issue("IDENTICAL_VERSION", "The next version is identical."));
  else if (comparison > 0) errors.push(issue("VERSION_DOWNGRADE", "The next version is older than the previous version."));
  const metadataChanged = previous.metadataHash !== next.metadataHash;
  const contentChanged = previous.contentHash !== next.contentHash;
  const incompatibleTargets = (next.targetAgents || []).filter((agent) => !(previous.targetAgents || []).includes(agent));
  if (incompatibleTargets.length) {
    errors.push(issue("INCOMPATIBLE_TARGET_AGENT", `Target-agent changes require compatibility review: ${incompatibleTargets.join(", ")}.`));
  }
  if (options.invalidProvenance) errors.push(issue("INVALID_PROVENANCE", "The update provenance is invalid."));
  if (options.tamperedMetadata) errors.push(issue("TAMPERED_METADATA", "The update metadata changed or does not match its verified binding."));
  if (options.sameVersionModifiedContent) {
    errors.push(issue("SAME_VERSION_MODIFIED_CONTENT", "The next version has modified content without a semantic version change."));
  }
  if (options.unsafe) errors.push(issue("UNSAFE_UPDATE", "The update contains unsafe or malicious instructions."));

  return {
    status: errors.length ? "rejected" : "ready-for-explicit-approval",
    action: "prepare-only",
    previous: {
      id: previous.id,
      version: previous.version,
      contentHash: previous.contentHash,
      metadataHash: previous.metadataHash
    },
    next: {
      id: next.id,
      version: next.version,
      contentHash: next.contentHash,
      metadataHash: next.metadataHash
    },
    changeSummary: {
      contentChanged,
      metadataChanged,
      compatibleTargetAgentChange: incompatibleTargets.length === 0
    },
    errors
  };
}

export function prepareRollback(previous, current, options = {}) {
  if (!previous || !current) throw new Error("Previous and current skill states are required.");
  if (options.authorized !== true) throw new Error("Rollback requires explicit simulated authorization.");
  const required = ["id", "version", "contentHash", "metadataHash", "provenance"];
  for (const field of required) {
    if (typeof previous[field] !== "string" || !previous[field]) {
      return {
        status: "rejected",
        action: "rollback-not-executable",
        errors: [issue("MISSING_PREVIOUS_VERSION", `Previous ${field} is missing or corrupt.`)]
      };
    }
  }
  if (!/^[a-f0-9]{64}$/.test(previous.contentHash) || !/^[a-f0-9]{64}$/.test(previous.metadataHash)) {
    return {
      status: "rejected",
      action: "rollback-not-executable",
      errors: [issue("CORRUPT_PREVIOUS_VERSION", "Previous content or metadata hash is corrupt.")]
    };
  }
  if (previous.id !== current.id) {
    return {
      status: "rejected",
      action: "rollback-not-executable",
      errors: [issue("ROLLBACK_SCOPE_SUBSTITUTION", "Rollback would substitute a different skill ID.")]
    };
  }
  return {
    status: "validated-plan",
    action: "rollback-plan-only",
    previousVersion: previous.version,
    previousContentHash: previous.contentHash,
    previousMetadataHash: previous.metadataHash,
    provenance: previous.provenance,
    currentVersion: current.version,
    integrity: "inspectable-dry-run",
    errors: []
  };
}
