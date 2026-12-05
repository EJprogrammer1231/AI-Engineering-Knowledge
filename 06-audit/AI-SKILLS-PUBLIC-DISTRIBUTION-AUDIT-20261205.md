# AI-SKILLS Public Distribution Audit

**Date:** 2026-12-05  
**Status:** Initial audit findings; see the [latest distribution validation report](./AI-SKILLS-DISTRIBUTION-VALIDATION-20261205.md) for implemented changes and current release blockers.

## Executive findings

At the time of this initial audit, the candidate contained the reusable knowledge base and four Node.js tool packages but was not a validated, complete public release. The candidate worktree had pre-existing modified and untracked files, the release integrity inventory was stale, five Agent Skills remained candidates, and an evaluation fixture advertised as runnable failed all tests. The latest status is recorded separately in the distribution validation report.

The complete current-worktree file classification is in the [public distribution manifest](./PUBLIC-DISTRIBUTION-MANIFEST-20261205.json). The proposed clean-clone procedure is in the [fresh-clone validation plan](./FRESH-CLONE-VALIDATION-PLAN-20261205.md).

## Scope and evidence

The inventory covered the entire candidate workspace, including hidden and ignored files, while excluding `.git` internals. Before these audit deliverables were created, 209 regular files were present; this included nine ignored local runtime/cache files. No `node_modules` directory, submodule, or package lockfile was found. All seven `package.json` files declare no runtime or development dependencies. A static scan of 46 JavaScript modules found no unresolved local imports or non-Node bare imports.

The read-only Git status showed eight modified tracked files and many pre-existing untracked files. They were preserved. No Git index, branch, history, remote, or publication operation was changed by this audit.

## Distribution completeness

The distribution depends on the full set of canonical guidance, governance, workflows, templates, approved Agent Skills, package sources/tests, and required configuration—not only the latest retrieval changes. In particular:

- The Knowledge Updater MCP server imports the brain and Ollama adapter from `universal-installer`; those modules are required even when installing no npm package.
- Project Bootstrap reads its templates from `project-bootstrap/templates/`; those templates are required.
- At initial audit, package documentation for Knowledge Updater and Intelligence Engine and a root workspace manifest were absent. These gaps have since been addressed; see the latest validation report.
- All product packages are private, repository-local Node.js ESM packages. This initial audit found no external dependencies; current root workspace and lockfile details are in the latest validation report.
- The project-bootstrap README records a withheld `init-git` test. Its suite passed 129 tests and skipped 11 platform-dependent cases in this Windows run; this is a known coverage limitation, not a missing runtime module.

### Release inventory integrity

At audit start, `RELEASE-INTEGRITY-MANIFEST.json` recorded 149 files. Comparison with the current workspace (excluding that manifest itself) found 208 files, 59 not listed, and 13 recorded hashes that no longer match. Nine of the unlisted files are ignored runtime/cache files; the remaining 50 are repository content absent from that inventory. The release manifest itself says its inventory is a candidate snapshot and remote verification was not performed. It must not be used as evidence that the present distribution is complete or integrity-verified.

`MANIFEST.json` describes version 1.2.0 as a release candidate and lists v1.0.0 as the published release. Its `root_files` list is not a complete file-level distribution inventory. The new manifest is an audit inventory, not a replacement release manifest or proof that these worktree files are in a public GitHub clone.

At initial audit, the file-level manifest contained 212 entries. Its current counts and selected file set are recorded in the latest distribution validation report and generated inventory.

## Owner review and exclusion decisions

- **Candidate skills:** the two baseline skills are distinguished from five candidates in `MANIFEST.json` and the skill index. All five candidates are located under `.agents/skills/`, where compatible hosts may discover them. Their inclusion, approval status, and source/provenance claims require owner review; presence is not approval.
- **Machine/session-specific reports:** at initial audit, these files contained local workstation, local service, external project, or session-state paths and were marked for exclusion: `AGENT-INTEGRATION-SPEC.md`, `CODEX-MCP-INTEGRATION-TEST.md`, `COPILOT-KNOWLEDGE-DELIVERY-VALIDATION.md`, `COPILOT-MCP-CONNECTION-REPAIR-REPORT.md`, `OLLAMA-COMPATIBILITY-REPORT.md`, `OLLAMA-SETUP-GUIDE.md`, `OLLAMA-TEST-REPORT.md`, `AI-SKILLS-AUDIT-20261205-080004.md`, `AI-SKILLS-RELIABILITY-AUDIT-20261205-081500.md`, `AI-SKILLS-RELIABILITY-INTEGRATION-VALIDATION-20261205-082000.md`, and `AI-SKILLS-BENCHMARK-RECOVERY-AND-BASELINE-20261205-2314.md`.
- **MCP config:** the root [.mcp.json](../.mcp.json) now lists only read-oriented tools, and the MCP server disables capture/rollback by default. Host discovery still requires separate verification.
- **Experiment artifacts:** all three `07-evaluation/real-agent-knowledge-delivery/` implementations are identical TODO stubs; each six-test suite fails 0/6. The existing [experiment report](../REAL-AGENT-KNOWLEDGE-DELIVERY-REPORT.md) marks that milestone NOT ACCEPTED. The experiment files are now excluded from product workspaces and release integrity rather than presented as verified distribution tests.
- **Runtime state:** nine `.ai-skills-brain/` and `.knowledge-updater/` files are ignored local indexes, embeddings, graph data, or retrieval logs; they are excluded from public distribution. `.gitignore` already excludes these roots.
- **Sensitive/MOPA scan:** a limited scan for common credential formats found no matches, and no `.env` or private-key file was in the inventory. This is not a complete secret audit. MOPA search found only incidental mentions in existing audit documents and no MOPA package or source artifacts.

The five candidate skill research records state that upstream prose, code, data, and assets were not copied, while also documenting source-license and verification limitations. That statement is not independent rights verification; review candidate content before release.

## Validation results

Observed in this worktree:

| Check | Result |
|---|---|
| Knowledge Updater | `npm test`: 34/34 passed |
| Knowledge validation | Passed after audit documents were added: 34 indexed references, 133 Markdown files, 7 classified skills |
| Project Bootstrap | `npm test`: 129 passed, 11 skipped, 0 failed; `npm run check` passed |
| Universal Installer | `npm test`: 41/41 passed; `npm run check` passed |
| Intelligence Engine | `npm test`: 5/5 passed; `npm run check` passed |
| Local JavaScript imports | 46 modules scanned; 0 unresolved imports |
| Real-agent delivery fixtures | Seed, A, and B each failed 0/6 because the implementation is the same TODO stub |
| Fresh-clone validation | Not performed; steps are proposed in the validation plan |

The skipped Project Bootstrap cases require unavailable symlink/permission behavior on this Windows host. Previous milestone work recorded a live MCP status/search check, but this audit did not establish host discovery in a clean clone or validate every supported agent.

## Initial recommendation and release blockers

Do not present the current full repository as a ready public developer distribution yet. Before release:

1. Select the exact publishable set using the file-level manifest; resolve every `NEEDS_OWNER_REVIEW` item and keep runtime state out.
2. Decide whether the five candidate skills are included, and if so, how compatible hosts should distinguish them from approved skills.
3. Sanitize or remove machine/session-specific audit reports; decide whether the red, unaccepted real-agent experiment belongs in the public distribution.
4. Update package documentation for Knowledge Updater and Intelligence Engine, and make the root README cover all included developer tools.
5. Regenerate the release integrity manifest and update release metadata for the exact, reviewed file set.
6. Execute the fresh-clone plan on the intended release ref, including the supported Copilot MCP host check.

This initial audit created the file-level manifest and validation plan. Its findings were updated by subsequent work; consult the latest report before making a release decision.
