import { createHash, randomUUID } from "node:crypto";

export const CONFIDENCE_LEVELS = Object.freeze(["VERIFIED", "STRONG_EVIDENCE", "TENTATIVE", "UNVERIFIED"]);

const HIGH_RISK_CUES = /\b(?:publish|credential|secret|policy|authorization|customer|organization|license|risk classification)\b/i;

export function shaFingerprint(value) {
  return createHash("sha256").update(String(value)).digest("hex");
}

export function classifyChangeRisk(proposal) {
  const text = JSON.stringify(proposal);
  return {
    policy: "NOT_ACTIVATED",
    level: HIGH_RISK_CUES.test(text) ? "OWNER_APPROVAL_REQUIRED" : "LOW_RISK_AUTOMATED_VALIDATION",
    reason: "This reports risk cues only; it does not activate a final owner risk policy."
  };
}

export function createProposal(input) {
  if (!input?.source || !input?.lesson || !input?.evidence) throw new Error("Source, lesson, and evidence are required.");
  if (!CONFIDENCE_LEVELS.includes(input.confidence)) throw new Error("A supported confidence level is required.");
  const proposal = {
    id: randomUUID(),
    stage: "DISCOVER",
    source: input.source,
    lesson: String(input.lesson).trim(),
    evidence: Array.from(input.evidence),
    confidence: input.confidence,
    scope: input.scope || "cross_project",
    createdAt: new Date().toISOString()
  };
  proposal.fingerprint = shaFingerprint(`${proposal.lesson}\n${proposal.scope}`);
  proposal.risk = classifyChangeRisk(proposal);
  return proposal;
}

export function advanceProposal(proposal, stage, details = {}) {
  const stages = ["DISCOVER", "EXTRACT", "VERIFY", "CLASSIFY", "COMPARE", "PREPARE", "VALIDATE", "AUTHORIZE_INTEGRATE", "MONITOR_RECOVER"];
  const current = stages.indexOf(proposal.stage);
  const next = stages.indexOf(stage);
  if (next < 0 || next !== current + 1) throw new Error("Lifecycle stages must advance exactly once in approved order.");
  if (stage === "AUTHORIZE_INTEGRATE" && proposal.risk.level === "OWNER_APPROVAL_REQUIRED" && details.ownerApproved !== true) {
    return { ...proposal, stage, status: "BLOCKED_OWNER_APPROVAL", audit: [...(proposal.audit || []), details] };
  }
  if (stage === "VALIDATE" && details.passed !== true) {
    return { ...proposal, stage, status: "VALIDATION_FAILED", audit: [...(proposal.audit || []), details] };
  }
  return { ...proposal, stage, status: stage === "MONITOR_RECOVER" ? "MONITORING" : "IN_PROGRESS", audit: [...(proposal.audit || []), details] };
}

export function recommendSource(source) {
  if (!source?.name || !source?.url) throw new Error("Source name and URL are required.");
  return {
    name: source.name,
    url: source.url,
    trust: source.trust || "UNVERIFIED",
    approved: false,
    status: "RECOMMENDED_NOT_APPROVED",
    reason: "Individual source approval is required before discovery or extraction."
  };
}

export function detectGap(input) {
  const observations = Array.isArray(input?.observations) ? input.observations : [];
  if (!observations.length) return [];
  return observations.map((observation) => ({
    id: randomUUID(),
    observation: String(observation),
    impact: Number.isFinite(input.impact) ? input.impact : 1,
    reuse: Number.isFinite(input.reuse) ? input.reuse : 1,
    confidence: input.confidence || "UNVERIFIED",
    risk: Number.isFinite(input.risk) ? input.risk : 1,
    frequency: Number.isFinite(input.frequency) ? input.frequency : 1,
    unresolvedCost: Number.isFinite(input.unresolvedCost) ? input.unresolvedCost : 1
  }));
}

export function prioritizeGaps(gaps) {
  return [...gaps].sort((left, right) => {
    const score = (gap) => gap.impact * 4 + gap.reuse * 3 + gap.frequency * 2 + gap.risk * 2 + gap.unresolvedCost - (gap.confidence === "UNVERIFIED" ? 2 : 0);
    return score(right) - score(left);
  });
}

export function freshnessDecision(input) {
  const impact = input?.impact === "high";
  const changing = input?.changing === true;
  if (impact && changing) return { intervalDays: 1, status: "FREQUENT" };
  if (impact) return { intervalDays: 7, status: "REGULAR" };
  return { intervalDays: 30, status: "STABLE" };
}
