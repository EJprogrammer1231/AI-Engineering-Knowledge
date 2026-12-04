# Provider Event Contract

Version 1 is the shared input boundary for provider adapters. Adapters may map host-specific metadata into this envelope, but must not fabricate missing observations. The normalized fields and the candidate are passed to the same evaluator and publisher.

```json
{
  "schemaVersion": 1,
  "provider": "codex",
  "eventId": "session-123-task-4",
  "observedAt": "2026-12-03T00:00:00.000Z",
  "sessionId": "session-123",
  "activity": { "kind": "completed-task", "summary": "Implemented a verified change." },
  "changedFiles": ["src/example.mjs"],
  "candidate": {
    "lesson": "Two or more actionable sentences supported by the supplied evidence.",
    "targetPath": "01-universal-skills/testing-and-verification.md",
    "sectionHeading": "Observed reusable lesson",
    "appliesTo": ["A concrete context where the observation applies."],
    "classification": {
      "category": "reusable_engineering",
      "scope": "cross_project",
      "rationale": "This mechanism applies to unrelated systems with the same engineering constraint."
    },
    "evidence": ["An inspected diff or observable output that supports the lesson."],
    "verification": [{ "command": "node --test", "result": "passed: 8 tests" }]
  }
}
```

`provider` must identify the adapter (`copilot` or `codex`). Classification is required and must identify a reusable engineering principle with cross-project scope and explain why it transfers. Project business rules, organization policies, customer requirements, and temporary decisions are rejected. Unknown or inconsistent scope is `insufficient-evidence`. Explicit scoped language in the lesson, heading, or applicability is rejected even when the classification claims cross-project scope.

`changedFiles`, evidence, and verification are observations supplied by the host/user; an adapter does not collect private transcript content. Evidence and verification qualify the lesson but are neither persisted as raw text nor copied into shared Markdown. The publisher stores only the generalized lesson and applicability text in the canonical document; a snapshot, evidence/verification counts, classification, and limited provenance metadata stay in the excluded history area. Missing support yields `insufficient-evidence`. Invalid or sensitive content yields `rejected`. Likely duplicates are not written. A potential conflict is journaled for human review and not published. A qualified candidate is written only to an existing canonical Markdown document with a snapshot, provenance record, and rollback ID.

Mixed candidates are not automatically rewritten. To publish a reusable principle derived from a specific project, submit only the sanitized, genuinely generalized principle and generic applicability; source-specific context can remain in evidence because it is not copied into the shared document. If the lesson itself mixes general and project-specific claims, the scope gate rejects it for resubmission as a separate candidate.

The relationship gate scans statement-sized units from every included canonical Markdown document; section headings are context only and do not dilute statement matching. It combines topic overlap with a bounded set of opposing action terms, locally scoped negation, existing `Applies to` text, and explicit environment or execution contexts. Likely duplicates return `duplicate`; supported direct or partial contradictions return `conflict`; recognized disjoint contexts may coexist; unresolved conditions or unsupported supersession claims return `insufficient-evidence`. An explicit supersession claim that references existing knowledge is held as `conflict` for human review and never replaces the old text automatically.

This is a deterministic safeguard, not full semantic understanding. It does not use embeddings or an AI provider, and its action and context vocabularies are intentionally limited. A candidate may still paraphrase a contradiction beyond the supported vocabulary, while similar terms can create false positives. Evidence, applicability, and supersession references are caller-supplied and are not independently proven. Review `conflict` and `insufficient-evidence` results before resubmitting or changing canonical guidance. No provider event can claim live host discovery merely because the CLI or MCP protocol works.
