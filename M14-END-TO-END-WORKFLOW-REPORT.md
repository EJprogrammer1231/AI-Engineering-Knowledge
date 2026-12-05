# M14 - Core Universal Skills Engine End-to-End Workflow Report

**Status:** PASS for controlled non-production lifecycle validation; NOT production-ready.

## 1. Existing capabilities reused

- Skill inventory and duplicate/conflict discovery.
- SKILL.md and skill.json schema/frontmatter validation.
- Content and metadata hash validation.
- Provenance and approval-scope reporting.
- Copilot staging, managed-marker, conflict, and update protections.
- Governance lifecycle, approval, release, and publishing-preview helpers.
- M7/M8 trust registry, signature, custody, checkpoint, and recovery tests.

## 2. New functionality implemented

Added `skill-engine/src/lifecycle.mjs` with deterministic, no-write lifecycle helpers for:

- Candidate discovery and proposal preparation.
- Content quality, static security, provenance, duplicate, conflict, and hash validation.
- Explicit non-production approval simulation.
- Temporary distribution planning.
- Version/update plan preparation.
- Rollback-plan preparation.

Added focused tests in `skill-engine/test/m14-lifecycle.test.mjs`.

## 3. Discovery and proposal results

The pilot candidate was synthetic and repository-authored. It remained in the proposed state and was never added to the canonical skill library. The existing `read-only-change-review` canonical pilot remains proposed and test-only.

## 4. Quality, security, and provenance

Validation tested structure, actionable content, credential-like patterns, suspicious execution patterns, provenance fields, duplicate IDs, similar purposes, content hashes, and metadata hashes.

Static validation is not a substitute for human security review or runtime testing.

## 5. Governance simulation

The approval simulation is memory-only and explicitly labeled `NON_PRODUCTION`. It binds skill ID, version, content hash, and metadata hash. Altered content and version substitution are rejected.

No production approval, trust root, credential, owner identity, release, or publication operation was created.

## 6. Actual Copilot evidence

VS Code was observed as build `1.149.0` / `fd90a6d...`. No Copilot extension or Copilot build was reported by `code --list-extensions --show-versions`.

An isolated package was generated successfully with no transformation and source content hash `c2a98971daf9ce7ce25032a3e01a86f08b4cd53881c7c529755f962d7d505b2a`. The package was removed. Actual Copilot discovery and invocation were not verified in M14.

## 7. Version and rollback validation

Update planning rejects identical versions, downgrades, target-agent incompatibility, invalid provenance, unsafe updates, and metadata/content ambiguity. Rollback planning rejects missing authorization, missing or corrupt previous state, and skill-ID substitution.

## 8. Real-project result

PC-BUILDER was accessible read-only. Its responsive-audit report contains a reusable, sanitized pattern: measure document width against viewport client width; preserve existing behavior; test mocked data; exercise keyboard/focus; and separate browser limitations from code findings.

The synthetic M14 candidate was used instead of importing project-specific facts. This avoids treating PC-BUILDER business rules or private implementation details as reusable shared knowledge.

## 9. Exact test results

- `node --test skill-engine/test/m14-lifecycle.test.mjs`: 6/6 passed.
- `node --test skill-engine/test/*.test.mjs`: 82/82 passed.
- `npm test`: passed 34 knowledge-updater tests, 42 universal-installer tests, 129 project-bootstrap tests with 11 platform skips, and 5 intelligence-engine tests.
- `npm run check`: passed.
- `npm run validate`: passed; 176 Markdown files checked, 186 integrity files verified.

## 10. Worktree and protected-state preservation

Pre-existing modified and untracked files were preserved. The five approved skill files and approval record were not added to or edited by M14. Package generation remained isolated and temporary.

## 11. Acceptance status

Recommended M14 acceptance: **PASS_WITH_LIMITATIONS**.

Remaining gates are production trust selection, actual host discovery evidence on an identified Copilot build, and separate authorization for any real write, update, release, publish, or rollback.
