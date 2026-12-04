const PROVIDERS = new Set(["copilot", "codex"]);

export function normalizeProviderEvent(event, expectedProvider) {
  if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error("Invalid provider event: expected an object.");
  if (event.schemaVersion !== 1) throw new Error("Invalid provider event: schemaVersion must be 1.");
  if (!PROVIDERS.has(event.provider) || event.provider !== expectedProvider) throw new Error(`Invalid provider event: expected provider ${expectedProvider}.`);
  const candidate = event.candidate;
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) throw new Error("Invalid provider event: candidate must be an object.");
  const text = (value) => typeof value === "string" && value.trim() ? value.trim() : "";
  const list = (value) => Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim()) : [];
  const classification = candidate.classification && typeof candidate.classification === "object" && !Array.isArray(candidate.classification)
    ? { category: text(candidate.classification.category), scope: text(candidate.classification.scope), rationale: text(candidate.classification.rationale) }
    : undefined;
  const verification = Array.isArray(candidate.verification) ? candidate.verification.filter((item) => item && typeof item.command === "string" && typeof item.result === "string").map(({ command, result }) => ({ command: command.trim(), result: result.trim() })) : [];
  return {
    provider: event.provider,
    eventId: text(event.eventId),
    observedAt: text(event.observedAt),
    activity: { kind: text(event.activity?.kind), summary: text(event.activity?.summary) },
    candidate: {
      lesson: text(candidate.lesson), targetPath: text(candidate.targetPath), sectionHeading: text(candidate.sectionHeading),
      appliesTo: list(candidate.appliesTo), evidence: list(candidate.evidence), verification,
      classification,
      sessionId: text(event.sessionId), changedFiles: list(event.changedFiles)
    }
  };
}

export function eventToCaptureInput(event) {
  return { ...event.candidate, provider: event.provider, eventId: event.eventId, observedAt: event.observedAt, activity: event.activity };
}
