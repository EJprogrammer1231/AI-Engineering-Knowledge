const CLASSIFICATION_SCOPES = new Map([
  ["reusable_engineering", "cross_project"],
  ["project_business_rule", "project"],
  ["organization_policy", "organization"],
  ["customer_requirement", "customer"],
  ["temporary_implementation_decision", "temporary"],
  ["unknown", "unknown"]
]);

const RESTRICTED_CATEGORY_LABELS = new Map([
  ["project_business_rule", "project-specific business rules"],
  ["organization_policy", "organization-specific policies"],
  ["customer_requirement", "customer-specific requirements"],
  ["temporary_implementation_decision", "temporary implementation decisions"]
]);

const EXPLICIT_SCOPE_CUES = [
  /\b(?:customer|client|tenant|organization|company|project)[ -]specific\b/i,
  /\b(?:internal|organization|company|customer|client|tenant)[ -](?:only|policy|requirement)\b/i,
  /\b(?:temporary|one-off|short-term)\s+(?:decision|workaround|rule|implementation)\b/i,
  /\bfor\s+[A-Z][A-Za-z0-9&.-]*(?:\s+[A-Z][A-Za-z0-9&.-]*){0,2}\s+only\b/,
  /\b[A-Z][A-Za-z0-9&.-]+-only\b/
];

export function evaluateKnowledgeScope(candidate = {}) {
  const classification = candidate.classification;
  if (!classification || typeof classification !== "object" || Array.isArray(classification)) {
    return { status: "insufficient-evidence", reason: "Declare the knowledge category, scope, and cross-project rationale before publishing." };
  }

  const expectedScope = CLASSIFICATION_SCOPES.get(classification.category);
  if (!expectedScope || !CLASSIFICATION_SCOPES.has(classification.category)) {
    return { status: "insufficient-evidence", reason: "The knowledge category is missing or unrecognized." };
  }
  if (classification.scope !== expectedScope) {
    return { status: "insufficient-evidence", reason: "The declared knowledge category and scope do not agree." };
  }
  if (classification.category === "unknown") {
    return { status: "insufficient-evidence", reason: "The knowledge scope could not be established." };
  }
  if (RESTRICTED_CATEGORY_LABELS.has(classification.category)) {
    return { status: "rejected", reason: `Shared publishing rejects ${RESTRICTED_CATEGORY_LABELS.get(classification.category)}.` };
  }

  const rationale = typeof classification.rationale === "string" ? classification.rationale.trim() : "";
  if (rationale.length < 40) {
    return { status: "insufficient-evidence", reason: "Explain why this engineering principle applies across unrelated projects." };
  }

  const publicText = [candidate.lesson, candidate.sectionHeading, ...(Array.isArray(candidate.appliesTo) ? candidate.appliesTo : [])]
    .filter((item) => typeof item === "string")
    .join("\n");
  if (EXPLICIT_SCOPE_CUES.some((pattern) => pattern.test(publicText))) {
    return { status: "rejected", reason: "The lesson or applicability text contains an explicit project, organization, customer, or temporary scope cue." };
  }

  return { status: "eligible", category: classification.category, scope: classification.scope };
}
