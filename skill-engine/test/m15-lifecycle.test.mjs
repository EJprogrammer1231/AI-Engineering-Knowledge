import assert from "node:assert/strict";
import test from "node:test";
import {
  discoverCandidate,
  prepareSkillProposal,
  prepareDistributionPackage,
  prepareUpdate,
  simulateOwnerApproval,
  validateSkillCandidate
} from "../src/lifecycle.mjs";

function makeM15Proposal() {
  const candidate = discoverCandidate({
    id: "responsive-overflow-evidence-review",
    title: "Responsive overflow evidence review",
    purpose: "Review responsive layout defects using measured viewport evidence and separate local from browser limitations.",
    source: "Sanitized synthetic development example",
    provenance: "Repository-authored synthetic fixture; inspired only by generic engineering principles",
    evidenceReferences: ["Synthetic fixture only"],
    reusableEngineeringValue: "Separates page overflow from local table overflow and distinguishes code findings from browser limitations.",
    targetAgents: ["copilot"],
    confidence: "high"
  });
  return prepareSkillProposal(candidate, {
    instructions: [
      "Compare document width with the browser document element client width.",
      "Separate page-level overflow from locally scrollable table or dialog regions.",
      "Use representative narrow, tablet, and desktop widths.",
      "Report browser, screen-reader, physical-device, and automation limitations separately.",
      "Do not modify files and do not claim a check was run unless evidence is available.",
      "The verification phrase for this synthetic proposal is M15-RESPONSIVE-OVERFLOW-PASS."
    ].join("\n")
  });
}

test("M15 synthetic proposal remains proposed and proposal-only", () => {
  const proposal = makeM15Proposal();
  const validation = validateSkillCandidate(proposal);
  assert.equal(validation.valid, true);
  assert.equal(proposal.promotionStatus, "SEPARATE_FROM_CANONICAL");
  assert.equal(proposal.metadata.approval.status, "proposed");
  assert.match(proposal.markdown, /M15-RESPONSIVE-OVERFLOW-PASS/);
});

test("M15 duplicate and conflict detection remains fail-closed", () => {
  const proposal = makeM15Proposal();
  const duplicate = validateSkillCandidate(proposal, {
    existingSkills: [{ id: proposal.metadata.id, directory: "skill-library/skills/responsive-overflow-evidence-review" }]
  });
  assert.equal(duplicate.valid, false);
  assert.ok(duplicate.errors.some((error) => error.code === "DUPLICATE_SKILL_ID"));
});

test("M15 distribution preview preserves identity and remains dry-run", () => {
  const proposal = makeM15Proposal();
  const approval = simulateOwnerApproval(proposal, {
    decision: "approve",
    simulatedOwnerIdentity: "m15-simulated-owner",
    authorizationRef: "M15_NON_PRODUCTION_ONLY"
  });
  const plan = prepareDistributionPackage(proposal, {
    approval,
    target: ".github/skills/responsive-overflow-evidence-review"
  });
  assert.equal(plan.mode, "temporary-distribution-dry-run");
  assert.equal(plan.sourceId, proposal.metadata.id);
  assert.equal(plan.sourceVersion, proposal.version);
  assert.equal(plan.sourceContentHash, proposal.contentHash);
  assert.equal(plan.transformation, "none");
});

test("M15 update plan rejects same-version modified content", () => {
  const previous = {
    id: "responsive-overflow-evidence-review",
    version: "0.1.0",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    targetAgents: ["copilot"]
  };
  const modified = {
    ...previous,
    contentHash: "c".repeat(64)
  };
  const plan = prepareUpdate(previous, modified, { sameVersionModifiedContent: true });
  assert.equal(plan.status, "rejected");
  assert.ok(plan.errors.some((error) => error.code === "IDENTICAL_VERSION"));
  assert.ok(plan.errors.some((error) => error.code === "SAME_VERSION_MODIFIED_CONTENT"));
});

test("M15 update plan rejects tampered metadata and downgrade", () => {
  const previous = {
    id: "responsive-overflow-evidence-review",
    version: "0.1.0",
    contentHash: "a".repeat(64),
    metadataHash: "b".repeat(64),
    targetAgents: ["copilot"]
  };
  const tampered = {
    ...previous,
    version: "0.2.0",
    metadataHash: "d".repeat(64)
  };
  const tamperedPlan = prepareUpdate(previous, tampered, { tamperedMetadata: true });
  assert.ok(tamperedPlan.errors.some((error) => error.code === "TAMPERED_METADATA"));

  const downgrade = {
    ...previous,
    version: "0.0.9",
    contentHash: "e".repeat(64),
    metadataHash: "f".repeat(64)
  };
  assert.ok(prepareUpdate(previous, downgrade).errors.some((error) => error.code === "VERSION_DOWNGRADE"));
});
