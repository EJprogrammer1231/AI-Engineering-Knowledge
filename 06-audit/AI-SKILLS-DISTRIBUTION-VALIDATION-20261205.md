# AI-SKILLS Distribution Validation

**Date:** 2026-12-05  
**Candidate status:** **NOT READY for public release**

## Summary

The candidate now has a root npm workspace and lockfile, package-level documentation, a file-classification inventory, manifest-checked installer copying, and read-only-by-default MCP configuration. A disposable manifest-built snapshot passed installation, workspace, validation, test, root-search, benchmark, and direct stdio MCP checks. The snapshot is not a clean Git clone or an approved release ref.

The final public-use recommendation remains **NOT READY**. Five candidate Agent Skills remain owner-review items; they are still present and discoverable in the unfiltered candidate checkout. Several local/session audit artifacts are excluded from the selected distribution. No release commit or remote publication was created, so the exact release tree cannot yet be tested as a Git clone.

## Repository-wide distribution scope

The file-level inventory is `PUBLIC-DISTRIBUTION-MANIFEST-20261205.json`. It records every regular file in the candidate worktree, including local runtime artifacts, and separates the selected distribution classes from review-only and excluded files. The release integrity inventory contains only files classified `REQUIRED_PUBLIC_DISTRIBUTION` or `OPTIONAL_PUBLIC_DOCUMENTATION`; it excludes runtime state, owner-review items, machine/session reports, unfinished experiments, secret/sensitive files, and MOPA material. The latest manifest lists 135 required and 22 optional files. The integrity inventory hashes 156 selected files, excluding itself.

Selected scope and exclusion totals are recorded in the JSON manifest. Five candidate Agent Skills and their supporting material remain `NEEDS_OWNER_REVIEW`; they are not added to the approved Agent Skill list and are not copied by the installer. Their existing presence in this checkout can still make them host-discoverable. The owner must decide their licensing, provenance, approval, and publication status before release.

The three `07-evaluation/real-agent-knowledge-delivery/` arms remain excluded from npm workspaces and release integrity. Each contains the same TODO implementation and its six-test suite fails; they are experiments, not completed product functionality. The unaccepted experiment report remains informational and does not change this status.

Audit reports with local workstation, local service, external project, or session-state details are retained in the worktree but excluded. They are not project artifacts for the public distribution. No local runtime index or cache is included. The audit found no file classified as secret/sensitive or MOPA; this is not a comprehensive secret scan.

## Root installation architecture

The root `package.json` declares four private npm workspaces: Knowledge Updater, Universal Installer, Project Bootstrap, and Intelligence Engine. The three unfinished evaluation arms are deliberately not workspaces. The root `package-lock.json` uses lockfile version 3 and contains only workspace links; package manifests declare no third-party dependencies. No install lifecycle scripts are defined.

The intended install is `npm install` from the repository root. Root commands cover setup, tests, syntax checks, knowledge validation, integrity verification, search, MCP, brain retrieval, Ollama checks, project bootstrap, and explicit project setup. Node.js 20+ and npm 9+ are external prerequisites. Ollama, Git (except when using Git-related commands), and AI-agent hosts are optional.

The Universal Installer now validates required/optional file sizes and SHA-256 values against the public distribution manifest before copying the AI-SKILLS repository. It excludes owner-review candidate skills, private/runtime files, and unaccepted items. Generic non-AI-SKILLS sources retain generic copy behavior, while runtime/cache directories are excluded. Existing target files remain preserved.

## MCP and privacy

The root `.mcp.json` uses relative repository paths and lists only `search_knowledge`, `brain_search`, and `brain_status`. The MCP server itself also omits capture and rollback tools by default; those tools require the process-level `AI_SKILLS_ENABLE_MCP_WRITES=1` opt-in. From the manifest-built snapshot, direct stdio initialization, tool listing, and a read-only `search_knowledge` call passed. VS Code Copilot discovery from a clean Git clone remains unverified; config presence and stdio success do not prove host discovery.

MCP/retrieval state is local under ignored `.knowledge-updater/` and `.ai-skills-brain/` directories. The installer may write `.ai-skills/ollama-status.json` into a target project; that file can contain a local executable path, endpoint, version, and model names and should be reviewed before sharing.

## Retrieval benchmark and monetary knowledge gap

The original historical queries and relevance judgments remain unrecoverable. The versioned `07-evaluation/retrieval-benchmark-v1/` dataset is a new benchmark with source-backed judgments frozen before evaluation against a canonical-only corpus. Its monetary-arithmetic query is an unscored coverage probe, not a ranking miss. The current snapshot result is preserved in [results-20261205-final-snapshot.json](../07-evaluation/retrieval-benchmark-v1/results-20261205-final-snapshot.json): dataset v1.0.0, dataset SHA-256 `4615195a03444a33e7f2c29e2ccc5eefcfb3d552456188f89443dd828a8cf628`, corpus snapshot SHA-256 `83c34ced06fe39830fab974f49d3155dffdbca236be83d15f8d19e180590b32b`, 49 canonical nodes, and 443 graph edges. The runner, implementation, and test hashes are also recorded in that result.

| Category | P@5 | Recall@5 | MRR | Irrelevant rate | Duplicate rate | Context chars | Latency ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| JavaScript fundamentals | 0.20 | 1.00 | 1.00 | 0.667 | 0 | 1,686 | 33 |
| Input validation and security | 0.20 | 1.00 | 1.00 | 0.800 | 0 | 3,309 | 23 |
| Automated testing | 0.20 | 1.00 | 1.00 | 0.750 | 0 | 2,209 | 22 |
| Monetary arithmetic | Unscored coverage probe: no directly relevant canonical source | — | — | — | — | 0 | 22 |
| React and frontend engineering | 0.20 | 1.00 | 1.00 | 0.750 | 0 | 2,596 | 22 |
| Backend/API engineering | 0.20 | 1.00 | 1.00 | 0.000 | 0 | 665 | 21 |
| Project architecture and tooling | 0.40 | 1.00 | 1.00 | 0.600 | 0 | 5,245 | 23 |

Across the six scored categories, aggregate P@5 is 0.2333, recall@5 1.0, MRR 1.0, irrelevant-result rate 68.2%, duplicate rate 0, and stale-source count 0. Mean context is 2,244 characters over all seven queries (2,618 over scored queries); maximum is 5,245. Mean latency is 23.7 ms overall and 24.0 ms over scored queries. These are a new baseline, not comparable to the unrecoverable historical benchmark. The prior generated run used a different corpus snapshot; both runs have the same rankings and non-latency metrics, while latency varies.

The corpus has no directly relevant JavaScript monetary-arithmetic guidance. Integer minor-unit and decimal-library advice remains a proposal, not approved canonical knowledge. No runtime dependency or generated monetary guidance was added.

## Validation results

### Manifest-built distribution snapshot

| Check | Result |
|---|---|
| Snapshot contents | 157 required/optional files, copied after source size/hash verification |
| Root workspace tests | 210 passed, 11 skipped, 0 failed |
| Knowledge Updater | 34/34 passed |
| Universal Installer | 42/42 passed |
| Project Bootstrap | 129 passed, 11 platform-dependent skips, 0 failed |
| Intelligence Engine | 5/5 passed |
| Root package syntax checks | Passed |
| Manifest-built snapshot `npm install` and `npm run setup` | Passed; four workspaces, no third-party dependencies |
| Manifest-built snapshot `npm ls --workspaces --depth=0` | Passed; all four required workspaces linked |
| Manifest-built snapshot `npm run validate` | Passed; knowledge, syntax, and 156-file integrity checks |
| Root search command in snapshot | Passed; canonical results returned |
| Root runtime commands in snapshot | `npm run brain -- status`, `npm run ollama -- status`, and `npm run bootstrap -- --help` passed; no model download or Ollama setup |
| Direct read-only MCP stdio smoke test | Passed; expected three tools and source-backed search response |
| Copilot MCP discovery from a clean Git clone | Not verified; no clean release ref was available |

The Project Bootstrap skips cover symlink and filesystem-permission behaviors unavailable on this Windows host. The dedicated `init-git` test remains withheld for the provenance reason documented in its package README.

The three broken links previously reported in `06-audit/AI-SKILLS-AUDIT-20261205-080004.md` now resolve to the verified Universal Installer test, implementation, and audit report. Snapshot validation also found a separate link to the excluded local-only `CODEX-MCP-INTEGRATION-TEST.md`; it was changed to a plain-text exclusion note. The final manifest-built snapshot's knowledge validation passed with 34 indexed references and 94 distributed Markdown files.

## Remaining release blockers

1. Owner review of all five candidate Agent Skills and their provenance/licensing evidence. Do not rely on or publish them as approved.
2. Resolve how to remove or separately package candidate source files from the unfiltered repository tree; they remain discoverable in this worktree.
3. Perform the final validation on a clean clone of an approved release commit/ref. This task forbids committing or publishing, so only a manifest-built file snapshot can be validated here.
4. Verify MCP server discovery and read-only retrieval in a clean-clone VS Code Copilot host. Direct stdio MCP smoke testing does not establish Copilot discovery.
5. Review the optional public documentation set and the retained local-only reports before publication.

## Changed files

The following is the complete `git status --short --untracked-files=all` path list at final validation. It intentionally includes pre-existing worktree changes as well as additions from the current work; it does not claim that every path was first changed in this task. All were preserved. No Git index, branch, remote, commit, or global configuration was changed.

Modified tracked paths:

- `.gitignore`
- `.mcp.json`
- `04-agent-adapters/vscode-agents/knowledge-updater-integration.md`
- `09-shared-knowledge/skill-index.md`
- `MANIFEST.json`
- `README.md`
- `RELEASE-INTEGRITY-MANIFEST.json`
- `docs/PRIVACY.md`
- `knowledge-updater/package.json`
- `knowledge-updater/src/mcp-server.mjs`
- `project-bootstrap/README.md`
- `scripts/validate-knowledge.mjs`
- `universal-installer/README.md`
- `universal-installer/package.json`
- `universal-installer/src/cli.mjs`
- `universal-installer/src/setup.mjs`
- `universal-installer/test/setup.test.mjs`

Untracked paths:

- `06-audit/AI-SKILLS-AUDIT-20261205-080004.md`
- `06-audit/AI-SKILLS-BENCHMARK-RECOVERY-AND-BASELINE-20261205-2314.md`
- `06-audit/AI-SKILLS-DISTRIBUTION-VALIDATION-20261205.md`
- `06-audit/AI-SKILLS-PUBLIC-DISTRIBUTION-AUDIT-20261205.md`
- `06-audit/AI-SKILLS-RELIABILITY-AUDIT-20261205-081500.md`
- `06-audit/AI-SKILLS-RELIABILITY-INTEGRATION-VALIDATION-20261205-082000.md`
- `06-audit/AI-SKILLS-RETRIEVAL-IMPROVEMENT-AND-FINAL-VALIDATION-20261205-2248.md`
- `06-audit/FRESH-CLONE-VALIDATION-PLAN-20261205.md`
- `06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json`
- `07-evaluation/real-agent-knowledge-delivery/A-codex-events.jsonl`
- `07-evaluation/real-agent-knowledge-delivery/A-last-message.md`
- `07-evaluation/real-agent-knowledge-delivery/A-no-retrieval/README.md`
- `07-evaluation/real-agent-knowledge-delivery/A-no-retrieval/package.json`
- `07-evaluation/real-agent-knowledge-delivery/A-no-retrieval/src/registration-validation.mjs`
- `07-evaluation/real-agent-knowledge-delivery/A-no-retrieval/test/registration-validation.test.mjs`
- `07-evaluation/real-agent-knowledge-delivery/B-brain-retrieval/README.md`
- `07-evaluation/real-agent-knowledge-delivery/B-brain-retrieval/package.json`
- `07-evaluation/real-agent-knowledge-delivery/B-brain-retrieval/src/registration-validation.mjs`
- `07-evaluation/real-agent-knowledge-delivery/B-brain-retrieval/test/registration-validation.test.mjs`
- `07-evaluation/real-agent-knowledge-delivery/seed/README.md`
- `07-evaluation/real-agent-knowledge-delivery/seed/package.json`
- `07-evaluation/real-agent-knowledge-delivery/seed/src/registration-validation.mjs`
- `07-evaluation/real-agent-knowledge-delivery/seed/test/registration-validation.test.mjs`
- `07-evaluation/retrieval-benchmark-v1/dataset.json`
- `07-evaluation/retrieval-benchmark-v1/results-20261205-final-snapshot.json`
- `07-evaluation/retrieval-benchmark-v1/results.json`
- `07-evaluation/retrieval-benchmark-v1/run.mjs`
- `ACCEPTANCE-CRITERIA.md`
- `AGENT-INTEGRATION-SPEC.md`
- `CODEX-MCP-INTEGRATION-TEST.md`
- `COPILOT-KNOWLEDGE-DELIVERY-VALIDATION.md`
- `COPILOT-MCP-CONNECTION-REPAIR-REPORT.md`
- `INSTALLATION-FLOW.md`
- `INSTALLER-ARCHITECTURE.md`
- `LOCAL-BRAIN-END-TO-END-ACCEPTANCE.md`
- `LOCAL-ENGINEERING-BRAIN-ARCHITECTURE.md`
- `LOCAL-ENGINEERING-BRAIN-BENCHMARK.md`
- `LOCAL-ENGINEERING-BRAIN-TEST-REPORT.md`
- `OLLAMA-COMPATIBILITY-REPORT.md`
- `OLLAMA-INTEGRATION-SPEC.md`
- `OLLAMA-SETUP-GUIDE.md`
- `OLLAMA-TEST-REPORT.md`
- `REAL-AGENT-KNOWLEDGE-DELIVERY-REPORT.md`
- `SECURITY-AND-SAFETY-SPEC.md`
- `SEMANTIC-RETRIEVAL-VALIDATION.md`
- `TOKEN-EFFICIENCY-COMPARISON.md`
- `UNIVERSAL-INSTALLER-AUDIT-REPORT.md`
- `UNIVERSAL-INSTALLER-ROADMAP.md`
- `intelligence-engine/README.md`
- `knowledge-updater/README.md`
- `package-lock.json`
- `package.json`
- `scripts/generate-release-integrity.mjs`
- `universal-installer/src/knowledge-brain.mjs`
- `universal-installer/src/ollama-adapter.mjs`
- `universal-installer/test/knowledge-brain.test.mjs`
- `universal-installer/test/ollama-adapter.test.mjs`
