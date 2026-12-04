---
name: knowledge-updater
description: Search and maintain the AI-SKILLS Markdown knowledge base. Use when relevant guidance should be retrieved or when completed engineering work produced a verified, reusable lesson.
---

# AI-SKILLS Knowledge Updater

AI-SKILLS Markdown remains the canonical knowledge source. Search indexes canonical guidance and `.agents/skills/` Agent Skills; use `search_knowledge` in a compatible MCP session, or run `node knowledge-updater/src/cli.mjs search "your query"` from the AI-SKILLS root. Searchability does not make Agent Skills eligible for updater publishing, which remains restricted to canonical knowledge folders. Copilot MCP events and Codex CLI events use the same version 1 event contract and shared evaluator.

After meaningful engineering work, capture a lesson only when it is reusable beyond one project and directly supported by inspected changes and an observed passing check. Name the changed files and exact verification command/result. State the conditions where the lesson applies and any limitations. Do not submit private chat history, prompts, secrets, personal data, guesses, or claims whose evidence was not observed.

When a qualified lesson is ready, select the closest existing canonical document under `00-core/`, `01-universal-skills/`, `02-specialized-skills/`, `03-technology-adapters/`, `04-agent-adapters/`, `09-shared-knowledge/`, `10-workflows/`, or `11-templates/`. Search first and improve an existing document rather than creating a duplicate. Call `capture_verified_knowledge` with:

- `lesson`: at least two complete, actionable sentences.
- `targetPath` and `sectionHeading`: the existing canonical Markdown file and a useful section.
- `appliesTo`: concrete conditions, not broad claims.
- `evidence`: observed files, diffs, outputs, or behavior.
- `verification`: named commands and observed results that passed.
- `sessionId` and `changedFiles`: provenance for the work.

For provider-aware capture, submit a version 1 event to `capture_provider_event` with `provider` set to `copilot` or `codex`. Codex can also run `node knowledge-updater/src/cli.mjs capture-provider codex <event.json>`; Copilot can use the MCP tool. Both adapters feed the same evaluator and publisher. Outcomes distinguish `applied`, `duplicate`, `conflict`, `insufficient-evidence`, and `rejected`. Applied updates save a before snapshot and provenance record under `12-archive/knowledge-updater-history/`; use `rollback_knowledge_update` with the update ID to restore an unchanged update. Evidence gates cannot independently prove an assistant's evidence claims, and lexical conflict checks require human judgment.

Every candidate must include `classification` with category, scope, and a rationale for cross-project reuse. Only `reusable_engineering` with `cross_project` scope is eligible. Classify project business rules, organization policies, customer requirements, and temporary implementation decisions explicitly; those are rejected. Missing, unknown, inconsistent, mixed, or unclear scope is not published. Submit a clean generalized lesson and generic applicability. Evidence, verification, and provenance qualify the candidate but are not copied into shared Markdown. Do not put customer or organization rules into a shared lesson or heading.
