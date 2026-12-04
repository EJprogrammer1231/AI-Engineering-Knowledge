import assert from "node:assert/strict";
import test from "node:test";
import { advanceProposal, classifyChangeRisk, createProposal, CONFIDENCE_LEVELS, recommendSource, detectGap, prioritizeGaps, freshnessDecision } from "../src/lifecycle.mjs";

test("proposal lifecycle advances in a provider-agnostic order", () => {
  const proposal = createProposal({
    source: "Synthetic verified engineering fixture",
    lesson: "A reusable rollback should preserve the exact pre-change snapshot.",
    evidence: ["Synthetic test observed a matching snapshot restoration."],
    confidence: "VERIFIED",
    scope: "cross_project"
  });
  let current = proposal;
  for (const stage of ["EXTRACT", "VERIFY", "CLASSIFY", "COMPARE", "PREPARE", "VALIDATE", "AUTHORIZE_INTEGRATE", "MONITOR_RECOVER"]) {
    current = advanceProposal(current, stage, stage === "VALIDATE" ? { passed: true } : stage === "AUTHORIZE_INTEGRATE" ? { ownerApproved: false } : {});
  }
  assert.equal(current.stage, "MONITOR_RECOVER");
  assert.equal(current.status, "MONITORING");
  assert.equal(CONFIDENCE_LEVELS.includes(current.confidence), true);
});

test("sensitive proposals require owner approval", () => {
  let proposal = createProposal({
    source: "Synthetic policy fixture",
    lesson: "Publishing reusable policy knowledge requires explicit owner authorization.",
    evidence: ["Synthetic policy test observed the authorization requirement."],
    confidence: "STRONG_EVIDENCE",
    scope: "cross_project"
  });
  for (const stage of ["EXTRACT", "VERIFY", "CLASSIFY", "COMPARE", "PREPARE", "VALIDATE"]) {
    proposal = advanceProposal(proposal, stage, stage === "VALIDATE" ? { passed: true } : {});
  }
  proposal = advanceProposal(proposal, "AUTHORIZE_INTEGRATE", { ownerApproved: false });
  assert.equal(proposal.status, "BLOCKED_OWNER_APPROVAL");
});

test("change risk engine reports risk without activating policy", () => {
  const result = classifyChangeRisk({ lesson: "Publish credentials in the shared repository." });
  assert.equal(result.policy, "NOT_ACTIVATED");
  assert.equal(result.level, "OWNER_APPROVAL_REQUIRED");
});

test("source recommendations remain unapproved until individually approved", () => {
  const result = recommendSource({ name: "Official engineering guide", url: "https://example.invalid/guide", trust: "STRONG_EVIDENCE" });
  assert.equal(result.status, "RECOMMENDED_NOT_APPROVED");
  assert.equal(result.approved, false);
});

test("gap prioritization adapts to impact reuse risk and unresolved cost", () => {
  const gaps = detectGap({
    observations: ["Repeated rollback failures", "Missing adapter capability"],
    impact: 5,
    reuse: 4,
    confidence: "VERIFIED",
    risk: 4,
    frequency: 3,
    unresolvedCost: 5
  });
  const prioritized = prioritizeGaps(gaps);
  assert.equal(prioritized.length, 2);
  assert.equal(freshnessDecision({ impact: "high", changing: true }).intervalDays, 1);
  assert.equal(freshnessDecision({ impact: "low", changing: false }).intervalDays, 30);
});
