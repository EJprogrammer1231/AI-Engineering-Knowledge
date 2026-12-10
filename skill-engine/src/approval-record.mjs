const approvalStatuses = new Set(["CODEX_AND_GITHUB_COPILOT", "CODEX_COMPATIBLE_AGENTS_ONLY"]);
const skillNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function approvalRecordMembers(record) {
  return [
    ...(Array.isArray(record?.skills) ? record.skills : []),
    ...(record?.skill && typeof record.skill === "object" ? [record.skill] : [])
  ];
}

export function expectedApprovedSkillsFromManifest(manifest) {
  const approvedPaths = manifest?.approved_agent_skills;
  const mirrorPaths = manifest?.copilot_skill_mirrors;
  if (!Array.isArray(approvedPaths) || !Array.isArray(mirrorPaths)) {
    throw new Error("MANIFEST.json must declare approved Agent Skill and Copilot mirror path arrays.");
  }
  if (Array.isArray(manifest.approved_codex_only_agent_skills) &&
      manifest.approved_codex_only_agent_skills.length) {
    throw new Error("Codex-only Agent Skills are outside this Codex/Copilot release scope.");
  }

  const expected = [];
  const names = new Set();
  for (const canonicalFile of approvedPaths) {
    const match = typeof canonicalFile === "string"
      ? canonicalFile.match(/^\.agents\/skills\/([a-z0-9]+(?:-[a-z0-9]+)*)\/SKILL\.md$/)
      : null;
    if (!match) throw new Error(`Invalid approved Agent Skill canonical path: ${canonicalFile}`);
    const [, name] = match;
    if (names.has(name)) throw new Error(`Duplicate approved Agent Skill identifier: ${name}`);
    names.add(name);
    expected.push({
      name,
      canonical_skill_file: canonicalFile,
      copilot_mirror_path: `.github/skills/${name}/`,
      host_scope: "CODEX_AND_GITHUB_COPILOT"
    });
  }

  const expectedMirrors = expected.map(({ name }) => `.github/skills/${name}/SKILL.md`);
  if (new Set(mirrorPaths).size !== mirrorPaths.length ||
      JSON.stringify([...mirrorPaths].sort()) !== JSON.stringify([...expectedMirrors].sort())) {
    throw new Error("MANIFEST.json Copilot mirror paths do not exactly match approved canonical skill identifiers.");
  }
  return expected.sort((left, right) =>
    left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
}

export function validateApprovalRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return ["Approval record must contain a JSON object."];
  }

  const errors = [];
  if (record.status !== "OWNER_APPROVAL_RESOLVED") {
    errors.push("Approval record status must be OWNER_APPROVAL_RESOLVED.");
  }
  if (!approvalStatuses.has(record.approved_host_scope)) {
    errors.push("Approval record must declare a supported approved_host_scope.");
  }
  if (record.skills !== undefined && !Array.isArray(record.skills)) {
    errors.push("Approval record skills must be an array when present.");
  }
  if (record.skill !== undefined &&
      (!record.skill || typeof record.skill !== "object" || Array.isArray(record.skill))) {
    errors.push("Approval record skill must be an object when present.");
  }
  if (record.skills !== undefined && record.skill !== undefined) {
    errors.push("Approval record must use either skill or skills, not both.");
  }

  const members = approvalRecordMembers(record);
  if (!members.length) {
    errors.push("Approval record must contain a skill or non-empty skills array.");
    return errors;
  }
  if (members.some((skill) => !skill || typeof skill !== "object" || Array.isArray(skill))) {
    errors.push("Approval record contains a malformed skill entry.");
  }

  const seenNames = new Set();
  for (const [index, skill] of members.entries()) {
    if (!skill || typeof skill !== "object" || Array.isArray(skill)) continue;
    const member = members.length > 1 ? `Skill entry ${index + 1}` : "Skill entry";
    if (typeof skill.name !== "string" || !skillNamePattern.test(skill.name)) {
      errors.push(`${member} must have a valid skill name.`);
      continue;
    }
    if (seenNames.has(skill.name)) errors.push(`Duplicate approval member: ${skill.name}.`);
    seenNames.add(skill.name);

    const expectedCanonical = `.agents/skills/${skill.name}/SKILL.md`;
    const canonicalFile = skill.canonical_skill_file || skill.skill_file ||
      (typeof skill.directory === "string" ? `${skill.directory}/SKILL.md` : null);
    if (canonicalFile !== expectedCanonical) {
      errors.push(`${skill.name} canonical skill path must be ${expectedCanonical}.`);
    }
    if (skill.approval_status !== "APPROVED") {
      errors.push(`${skill.name} must declare approval_status APPROVED.`);
    }
    if (!approvalStatuses.has(skill.host_scope)) {
      errors.push(`${skill.name} must declare a supported host_scope.`);
    } else if (skill.host_scope !== record.approved_host_scope) {
      errors.push(`${skill.name} host_scope must match the approval record scope.`);
    }
    if (skill.host_scope === "CODEX_AND_GITHUB_COPILOT" &&
        skill.copilot_mirror_path !== `.github/skills/${skill.name}/`) {
      errors.push(`${skill.name} must declare the exact Copilot mirror path.`);
    }
    if (skill.host_scope === "CODEX_COMPATIBLE_AGENTS_ONLY" &&
        skill.copilot_mirror_path !== undefined) {
      errors.push(`${skill.name} Codex-only approval cannot declare a Copilot mirror.`);
    }
    if (typeof skill.provenance !== "string" || !skill.provenance.trim()) {
      errors.push(`${skill.name} must record provenance.`);
    }
    if (typeof skill.license !== "string" || !skill.license.trim()) {
      errors.push(`${skill.name} must record license information.`);
    }
    if (skill.content_sha256 !== undefined &&
        (typeof skill.content_sha256 !== "string" || !/^[a-f0-9]{64}$/.test(skill.content_sha256))) {
      errors.push(`${skill.name} content_sha256 must be a lowercase SHA-256 digest.`);
    }
  }
  return errors;
}

export function assertValidApprovalRecordCoverage(recordEntries, expectedSkills) {
  const errors = [];
  const expectedByName = new Map();
  for (const expected of expectedSkills) {
    if (!expected || typeof expected.name !== "string" || !skillNamePattern.test(expected.name)) {
      errors.push("Expected skill registration contains an invalid skill name.");
      continue;
    }
    if (expectedByName.has(expected.name)) {
      errors.push(`Duplicate expected skill registration: ${expected.name}.`);
      continue;
    }
    expectedByName.set(expected.name, expected);
  }

  const seenNames = new Set();
  const seenRecordPaths = new Set();
  for (const entry of recordEntries) {
    if (!entry || typeof entry.path !== "string" || !entry.path) {
      errors.push("Approval record entry must have a path.");
      continue;
    }
    if (seenRecordPaths.has(entry.path)) errors.push(`Duplicate approval record path: ${entry.path}.`);
    seenRecordPaths.add(entry.path);

    const record = entry.record ?? entry.value;
    for (const message of validateApprovalRecord(record)) {
      errors.push(`${entry.path}: ${message}`);
    }
    for (const skill of approvalRecordMembers(record)) {
      if (!skill || typeof skill.name !== "string") continue;
      if (seenNames.has(skill.name)) {
        errors.push(`Approval member ${skill.name} appears in more than one record.`);
      }
      seenNames.add(skill.name);
      const expected = expectedByName.get(skill.name);
      if (!expected) {
        errors.push(`Approval record contains unregistered skill ${skill.name}.`);
        continue;
      }
      const canonicalFile = skill.canonical_skill_file || skill.skill_file ||
        (typeof skill.directory === "string" ? `${skill.directory}/SKILL.md` : null);
      if (canonicalFile !== expected.canonical_skill_file) {
        errors.push(`${skill.name} approval does not map to its registered canonical path.`);
      }
      if (skill.host_scope !== expected.host_scope || record?.approved_host_scope !== expected.host_scope) {
        errors.push(`${skill.name} approval scope does not match its registered host scope.`);
      }
      if (expected.copilot_mirror_path &&
          skill.copilot_mirror_path !== expected.copilot_mirror_path) {
        errors.push(`${skill.name} approval does not map to its registered Copilot mirror.`);
      }
    }
  }
  for (const name of expectedByName.keys()) {
    if (!seenNames.has(name)) errors.push(`No valid approval record covers registered skill ${name}.`);
  }
  if (errors.length) throw new Error(errors.join("\n"));
}
