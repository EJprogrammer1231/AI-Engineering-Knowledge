import { createHash, randomUUID } from "node:crypto";

export const CONFIDENCE_LEVELS = Object.freeze(["VERIFIED", "STRONG_EVIDENCE", "TENTATIVE", "UNVERIFIED"]);

const HIGH_RISK_CUES = /\b(?:publish|credential|secret|policy|authorization|customer|organization|license|risk classification)\b/i;
const LIFECYCLE_TRANSITIONS = Object.freeze({
  DISCOVER: "EXTRACT",
  EXTRACT: "VERIFY",
  VERIFY: "CLASSIFY",
  CLASSIFY: "COMPARE",
  COMPARE: "PREPARE",
  PREPARE: "VALIDATE",
  VALIDATE: "AUTHORIZE_INTEGRATE",
  AUTHORIZE_INTEGRATE: "MONITOR_RECOVER"
});
const LIFECYCLE_STAGES = new Set(["DISCOVER", ...Object.keys(LIFECYCLE_TRANSITIONS), "MONITOR_RECOVER"]);
const APPROVAL_ASSERTION = Object.freeze({
  status: "ASSERTED",
  ownerApproved: true,
  authenticated: false
});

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
    createdAt: new Date().toISOString(),
    approval: null,
    audit: []
  };
  proposal.fingerprint = shaFingerprint(`${proposal.lesson}\n${proposal.scope}`);
  proposal.risk = classifyProposalRisk(proposal);
  return proposal;
}

function classifyProposalRisk(proposal) {
  return classifyChangeRisk({
    source: proposal.source,
    lesson: proposal.lesson,
    evidence: proposal.evidence,
    confidence: proposal.confidence,
    scope: proposal.scope
  });
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateProposalState(proposal) {
  if (!isRecord(proposal) ||
      typeof proposal.id !== "string" ||
      typeof proposal.source !== "string" ||
      typeof proposal.lesson !== "string" ||
      !proposal.lesson.trim() ||
      !Array.isArray(proposal.evidence) ||
      !CONFIDENCE_LEVELS.includes(proposal.confidence) ||
      typeof proposal.scope !== "string" ||
      !LIFECYCLE_STAGES.has(proposal.stage) ||
      !Array.isArray(proposal.audit)) {
    throw new Error("Malformed lifecycle proposal.");
  }
  if (proposal.fingerprint !== shaFingerprint(`${proposal.lesson}\n${proposal.scope}`)) {
    throw new Error("Lifecycle proposal fingerprint is inconsistent.");
  }
  const expectedRisk = classifyProposalRisk(proposal);
  if (!isRecord(proposal.risk) ||
      proposal.risk.policy !== expectedRisk.policy ||
      proposal.risk.level !== expectedRisk.level ||
      proposal.risk.reason !== expectedRisk.reason) {
    throw new Error("Lifecycle proposal risk is inconsistent with its content.");
  }
  let auditStage = "DISCOVER";
  let auditStatus;
  let approvalEvent = false;
  for (const entry of proposal.audit) {
    if (!isRecord(entry) ||
        Object.keys(entry).sort().join(",") !== "details,stage,status" ||
        !LIFECYCLE_STAGES.has(entry.stage) ||
        !["IN_PROGRESS", "BLOCKED_OWNER_APPROVAL", "VALIDATION_FAILED", "MONITORING"].includes(entry.status) ||
        !isRecord(entry.details)) {
      throw new Error("Malformed lifecycle audit history.");
    }

    const approvalRecovery = auditStatus === "BLOCKED_OWNER_APPROVAL" &&
      entry.stage === "AUTHORIZE_INTEGRATE" &&
      entry.details.ownerApproved === true;
    const validationRecovery = auditStatus === "VALIDATION_FAILED" &&
      entry.stage === "VALIDATE" &&
      entry.details.passed === true;
    if (!approvalRecovery && !validationRecovery && LIFECYCLE_TRANSITIONS[auditStage] !== entry.stage) {
      throw new Error("Lifecycle audit history contains a prohibited transition.");
    }

    let expectedStatus = "IN_PROGRESS";
    if (entry.stage === "VALIDATE" && entry.details.passed !== true) {
      expectedStatus = "VALIDATION_FAILED";
    } else if (entry.stage === "AUTHORIZE_INTEGRATE" && entry.details.ownerApproved !== true) {
      expectedStatus = "BLOCKED_OWNER_APPROVAL";
    } else if (entry.stage === "AUTHORIZE_INTEGRATE") {
      approvalEvent = true;
    } else if (entry.stage === "MONITOR_RECOVER") {
      if (!approvalEvent) throw new Error("Lifecycle audit history reaches monitoring without approval.");
      expectedStatus = "MONITORING";
    }
    if (entry.status !== expectedStatus) {
      throw new Error("Lifecycle audit status is inconsistent with its transition details.");
    }
    auditStage = entry.stage;
    auditStatus = entry.status;
  }

  if (proposal.audit.length === 0) {
    if (proposal.stage !== "DISCOVER" || proposal.status !== undefined) {
      throw new Error("Initial lifecycle proposal state is inconsistent.");
    }
  } else if (auditStage !== proposal.stage || auditStatus !== proposal.status) {
    throw new Error("Lifecycle proposal state does not match its audit history.");
  }

  if (proposal.approval === null) {
    if (approvalEvent) throw new Error("Lifecycle approval field is inconsistent with its audit history.");
  } else if (!isRecord(proposal.approval) ||
      Object.keys(proposal.approval).sort().join(",") !== Object.keys(APPROVAL_ASSERTION).sort().join(",") ||
      proposal.approval.status !== APPROVAL_ASSERTION.status ||
      proposal.approval.ownerApproved !== true ||
      proposal.approval.authenticated !== false ||
      !approvalEvent) {
    throw new Error("Lifecycle approval field is inconsistent with its audit history.");
  }

  if (proposal.status === "BLOCKED_OWNER_APPROVAL" &&
      (proposal.stage !== "AUTHORIZE_INTEGRATE" ||
       proposal.audit.at(-1).details.ownerApproved === true)) {
    throw new Error("Blocked approval state is inconsistent.");
  }
  if (proposal.status === "VALIDATION_FAILED" &&
      (proposal.stage !== "VALIDATE" || proposal.audit.at(-1).details.passed === true)) {
    throw new Error("Failed validation state is inconsistent.");
  }
  if (proposal.status === "MONITORING" &&
      (proposal.stage !== "MONITOR_RECOVER" || !approvalEvent || proposal.approval === null)) {
    throw new Error("Monitoring state requires an approval assertion.");
  }
}

export function advanceProposal(proposal, stage, details = {}) {
  validateProposalState(proposal);
  if (!LIFECYCLE_STAGES.has(stage) || !isRecord(details)) {
    throw new Error("Invalid lifecycle transition input.");
  }

  const approvalRecovery = proposal.status === "BLOCKED_OWNER_APPROVAL" &&
    stage === "AUTHORIZE_INTEGRATE" &&
    details.ownerApproved === true;
  const validationRecovery = proposal.status === "VALIDATION_FAILED" &&
    stage === "VALIDATE" &&
    details.passed === true;
  if (proposal.status === "BLOCKED_OWNER_APPROVAL" && !approvalRecovery) {
    throw new Error("Proposal is blocked pending explicit owner approval.");
  }
  if (proposal.status === "VALIDATION_FAILED" && !validationRecovery) {
    throw new Error("Proposal validation failed; retry validation before advancing.");
  }
  if (!approvalRecovery && !validationRecovery && LIFECYCLE_TRANSITIONS[proposal.stage] !== stage) {
    throw new Error("Lifecycle stages must advance through an explicitly permitted transition.");
  }

  let status = "IN_PROGRESS";
  let approval = proposal.approval;
  if (stage === "VALIDATE" && details.passed !== true) {
    status = "VALIDATION_FAILED";
  } else if (stage === "AUTHORIZE_INTEGRATE" && details.ownerApproved !== true) {
    status = "BLOCKED_OWNER_APPROVAL";
  } else if (stage === "AUTHORIZE_INTEGRATE") {
    approval = { ...APPROVAL_ASSERTION };
  } else if (stage === "MONITOR_RECOVER") {
    if (approval === null || !proposal.audit.some((entry) =>
      entry.stage === "AUTHORIZE_INTEGRATE" &&
      entry.status === "IN_PROGRESS" &&
      entry.details.ownerApproved === true
    )) {
      throw new Error("Monitoring requires an explicit approval assertion.");
    }
    status = "MONITORING";
  }

  const auditDetails = JSON.parse(JSON.stringify(details));
  const updated = {
    ...proposal,
    stage,
    status,
    approval,
    audit: [...proposal.audit, { stage, status, details: auditDetails }]
  };
  validateProposalState(updated);
  return updated;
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
