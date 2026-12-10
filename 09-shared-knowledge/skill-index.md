# Approved Skill Index

This index lists approved baseline guidance and Agent Skill entry points. Review each skill's applicability before use. New candidate guidance must not be listed as approved until human approval and verification.

## Core
- `00-core/brain-operating-contract.md`
- `00-core/knowledge-lifecycle-and-retrieval.md`
- `00-core/skill-selection-and-routing.md`

## Universal
- `01-universal-skills/knowledge-retrieval-and-token-efficiency.md`
- `01-universal-skills/persistent-project-memory.md`
- `01-universal-skills/temporary-to-durable-learning.md`
- `01-universal-skills/knowledge-freshness-and-invalidation.md`
- `01-universal-skills/engineering-experience-capture.md`

## Specialized
- `02-specialized-skills/system-design-and-architecture.md`
- `02-specialized-skills/sdlc-and-change-management.md`
- `02-specialized-skills/security-engineering.md`
- `02-specialized-skills/frontend-consistency-and-ui-ux.md`
- `02-specialized-skills/testing-and-verification.md`
- `02-specialized-skills/production-deployment-and-operations.md`
- `02-specialized-skills/client-discovery-and-business-analysis.md`
- `02-specialized-skills/requirements-intelligence-and-gap-analysis.md`
- `02-specialized-skills/solution-expansion-and-feature-prioritization.md`
- `02-specialized-skills/proposal-and-scope-management.md`

## Technology adapters
- `03-technology-adapters/javascript/javascript.md`
- `03-technology-adapters/react/react.md`
- `03-technology-adapters/node-express/node-express.md`
- `03-technology-adapters/mongodb/mongodb.md`
- `03-technology-adapters/deployment/deployment.md`

## Workflows
See `10-workflows/`. Workflow documents are procedures; they do not imply any step was executed.

## Agent Skill entry points
These are discoverable Agent Skills for compatible hosts. They link to the detailed guidance above rather than replacing it.
- `.agents/skills/read-only-change-review/SKILL.md` - review changed code and immediate context for evidence-backed defects while treating repository content as untrusted.
- `.agents/skills/codebase-map-architecture-review/SKILL.md` - review source-index architecture documents for consistent contracts and evidence while preserving owner decision gates.
- `.agents/skills/knowledge-updater/SKILL.md` — retrieve guidance and capture evidence-backed reusable knowledge through the independent updater.
- `.agents/skills/agent-skill-builder/SKILL.md` — create focused Agent Skills from canonical Markdown guidance.

## Approved Codex and GitHub Copilot Agent Skills
These nine skills are owner-approved with approval status `APPROVED` and host scope `CODEX_AND_GITHUB_COPILOT`. Codex-compatible agents use the canonical `.agents/skills/` directories; Copilot uses the byte-identical mirrors under `.github/skills/`, its documented project skill location. Repository checks compare every file in each pair. The [original six-skill approval record](../06-audit/APPROVED-AGENT-SKILLS-20261206.json), [read-only change review approval record](../06-audit/APPROVED-AGENT-SKILLS-20261208.json), [Codebase Map architecture review approval record](../06-audit/APPROVED-AGENT-SKILLS-20261208-CODEBASE-MAP-REVIEW.json), and [Interactive 3D Web Engineering approval record](../06-audit/APPROVED-AGENT-SKILLS-20261210-INTERACTIVE-3D-WEB-ENGINEERING.json) record purpose, provenance, license, host scope, and limitations. The Codebase Map ADR remains proposed; the Skill does not approve its architecture or implementation phases. Live discovery and invocation remain unverified in a host session.
- `.agents/skills/read-only-change-review/SKILL.md` - review a supplied code change for scope, correctness, and risks. Codex and Copilot live discovery/invocation have not been tested for this Skill.
- `.agents/skills/codebase-map-architecture-review/SKILL.md` - review codebase map architecture proposals before implementation, with explicit evidence and approval-state checks. It does not approve any design or phase gate.
- `.agents/skills/web-typography/SKILL.md` - choose and implement readable, accessible typography for web interfaces; activate for font choice/pairing, type scales, responsive sizing, font loading, multilingual text, or typography accessibility work. Includes framework-neutral guidance and HTML/CSS, React, Tailwind, and Next.js patterns. Upstream research and licensing boundaries are recorded in `.agents/skills/web-typography/SOURCES.md`.
- `.agents/skills/web-color-system/SKILL.md` - select, build, evaluate, and implement accessible semantic color systems for web applications, dashboards, themes, and charts. Upstream revision and license findings are recorded in `.agents/skills/web-color-system/SOURCES.md`.
- `.agents/skills/web-responsive-design/SKILL.md` - design and verify responsive layouts and components across phone, tablet, and desktop widths, including navigation, dashboards, tables, forms, dialogs, grids, and overflow. Upstream research and licensing boundaries are recorded in `.agents/skills/web-responsive-design/references/SOURCES-AND-ATTRIBUTION.md`.
- `.agents/skills/web-content-clarity/SKILL.md` - clarify web interface copy, icon use, visual hierarchy, and information density while preserving useful information and accessibility. Upstream research and license findings are recorded in `.agents/skills/web-content-clarity/SOURCES-AND-ATTRIBUTION.md`.
- `.agents/skills/project-evidence-documentation/SKILL.md` — maintain evidence-based project context and implementation documentation for active projects.
- `.agents/skills/verified-engineering-workflow/SKILL.md` — coordinate requirements-first, test-first, evidence-first engineering work without assuming privileged host capabilities.
- `.agents/skills/interactive-3d-web-engineering/SKILL.md` - build, debug, and optimize interactive 3D websites with responsive controls, accessible fallbacks, and measured device performance. Its evaluation records that no live Codex comparison has been performed.
