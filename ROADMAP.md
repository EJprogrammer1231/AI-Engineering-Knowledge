# AI-SKILLS Roadmap

Status values: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `PASSED`, `PASSED_WITH_DOCUMENTED_LIMITATIONS`, `SUPERSEDED_HISTORICAL`.

## Public Release

- Objective: publish a verified, sanitized AI-SKILLS release.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Exit criteria: reconstructed candidate, excluded-material contamination checks, security and rights evidence, integrity verification, authenticated GitHub push, tag, and release verification.
- Evidence: public repository, `main` branch, annotated `v1.4.1` tag, and verified GitHub Release; see M25 through M27 for release evidence and limitations.
- Limitation: independent file-by-file legal rights review remains a documented publication limitation.

## Intelligence Expansion

- Objective: implement discover, extract, verify, classify, compare, prepare, authorize/integrate, monitor, and recover.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Deliverables: knowledge search, evidence-gated capture, scope classification, conflict detection, supersession review, rollback, provenance journal, and watch mode.
- Evidence: 34 Knowledge Updater tests pass in the candidate.
- Evidence: provider-agnostic lifecycle engine, source recommendation, adaptive freshness, gap detection, adaptive prioritization, and owner-approval blocking tests.
- Limitation: continuous network discovery and a graphical owner-approval UI remain not implemented; no sensitive change is auto-authorized.

## Universal Installer and Environment Manager

- Objective: configure an empty or existing workspace without overwriting user files.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Deliverables: sibling knowledge setup, subsequent-project connection, coding-agent discovery, modular adapters, and explicit confirmation.
- Evidence: first-time setup, subsequent-project connect, agent discovery, explicit guarded sync, commit, push, rollback, and verification modules with tests.
- Limitation: Codex and Claude commands are unavailable on this host; Copilot CLI installation/command is not functional, so live adapter behavior is not verified.

## Real Project Workflow Validation

- Objective: demonstrate end-to-end project setup, capture, privacy filtering, authorization, synchronization, verification, and rollback.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Exit criteria: synthetic end-to-end evidence without customer or secret data.
- Evidence: 7 installer tests include setup, connect, privacy rejection, guarded sync, and exact working-state verification in synthetic workspaces.
- Limitation: no customer project was used and live synchronization to a central remote was not executed.

## Provider-Agnostic Integration

- Objective: keep core knowledge and lifecycle rules independent from provider hosts.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Evidence: provider event contract and shared knowledge updater.
- Evidence: provider-neutral event contract, Codex/Copilot adapters, shared updater, and modular installer adapters.
- Limitation: live Codex, Copilot, and Claude host behavior remains unavailable or unverified on this machine.

## Change Risk Classification Engine

- Objective: produce risk-aware proposals without silently authorizing sensitive changes.
- Status: `BLOCKED_OWNER_DECISION`
- Deliverables: noncontroversial risk-cue reporting and owner-approval blocking infrastructure.
- Evidence: Intelligence Engine tests verify the policy remains `NOT_ACTIVATED` and owner approval is required for sensitive cues.
- Owner decision required: activate or reject a final risk-classification policy.

## M18 Release Candidate Owner Review

- Objective: identify the exact proposed release-candidate scope and prepare owner decisions before any commit.
- Status: `BLOCKED_PENDING_OWNER_REVIEW`
- Evidence: M17 verified installation and validation from an isolated dirty-candidate distribution snapshot; the current committed `main` still lacks the root `package.json`.
- Owner decisions required: disposition of the proposed `read-only-change-review` sample; rights and provenance review; intended scope for optional and historical evidence; whether to include M18 review reports in a future source commit.
- Authorization: `COMMIT_NOT_AUTHORIZED`. This milestone does not stage, commit, push, tag, or publish.
- Reports: see `12-archive/release-evidence/M18-END-TO-END-REPORT.md`, `12-archive/release-evidence/M18-WORKTREE-CLASSIFICATION.md`, `12-archive/release-evidence/M18-RELEASE-CANDIDATE-MANIFEST.md`, and `12-archive/release-evidence/M18-EXCLUSION-MANIFEST.md`.

## M19 Release Manifest Finalization

- Objective: finalize an exact public payload and pre-commit validation package after applying the owner decisions.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Evidence: 242 included paths and 101 exclusions are listed in the exact M19 manifests; protected hashes match the M17 baseline; the isolated public payload passed offline installation, tests, checks, validation, and integrity verification.
- Owner decisions applied: exclude `read-only-change-review` from the public payload while retaining it internally as proposed/unapproved; record the owner's original-content and MIT authority declaration without claiming legal clearance.
- Historical evidence: M16-M19 reports remain internal and are excluded from the public payload. M18 review-only reports are recommended to remain internal; exact source-commit scope still requires explicit owner authorization.
- Limitation: validation used a temporary snapshot of the dirty candidate, not a clean Git clone. The committed `main` revision still lacks the root `package.json`.
- Authorization: `COMMIT_NOT_AUTHORIZED`. No staging, commit, push, tag, release, or publication occurred.
- Reports: see `12-archive/release-evidence/M19-END-TO-END-REPORT.md`, `12-archive/release-evidence/M19-FINAL-RELEASE-MANIFEST.md`, `12-archive/release-evidence/M19-FINAL-EXCLUSION-MANIFEST.md`, and `12-archive/release-evidence/M19-PRE-COMMIT-VALIDATION.md`.

## M20 Final Commit Scope Verification

- Objective: reconcile the current worktree with the owner-confirmed M19 release scope and prepare an exact, hypothetical staging preview.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Evidence: all 242 included and 101 excluded M19 paths reconcile exactly with the pre-M20 worktree; the six protected hashes match; root package, lockfile, workspace, dependency, and required-script consistency checks pass.
- Scope: all M16-M19 reports remain internal; the six M20 audit reports are separately classified as internal and excluded from the public payload. The current inventory is refreshed to account for those six additional audit files without changing M19's historical 242/101 counts.
- Limitation: validation remains candidate-worktree evidence. The checked-out commit is still `4aabad73d690ba00c807f85aa42c94c84e1d4696`; a real clean clone of the uncommitted candidate has not been achieved.
- Authorization: `COMMIT_NOT_AUTHORIZED`. No files are staged; no commit, push, tag, release, or publication is authorized or performed.
- Internal M20 audit reports are retained in the candidate worktree and excluded from the public payload.

## M21 Final Commit Review and Explicit Owner Authorization

- Objective: inspect the exact 116-path staging preview, reconcile scope and protected content, and prepare a human-readable commit authorization request without mutating the Git index or history.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Evidence: M21 exact staging, scope reconciliation, protected-content verification, packaging consistency, and post-commit validation reports are present.
- Scope: the M19 242-path included distribution and M20 107-path exclusion baseline remain reconciled; the six M21 reports are retained internally and excluded. All M16-M21 reports remain internal.
- Protected content: five approved skill instruction hashes and the approved-skill record hash match the M20 evidence.
- Limitation: no clean-clone validation of the uncommitted candidate is claimed; live host integration and independent legal clearance remain separate.
- Authorization: `COMMIT_NOT_AUTHORIZED`. No files are staged; no commit, push, tag, release, or publication occurred.
- Reports: see `12-archive/release-evidence/M21-END-TO-END-REPORT.md`, `12-archive/release-evidence/M21-EXACT-STAGING-REVIEW.md`, `12-archive/release-evidence/M21-RELEASE-SCOPE-RECONCILIATION.md`, `12-archive/release-evidence/M21-PROTECTED-CONTENT-VERIFICATION.md`, `12-archive/release-evidence/M21-COMMIT-AUTHORIZATION-REQUEST.md`, and `12-archive/release-evidence/M21-POST-COMMIT-VALIDATION-PLAN.md`.

## M22 Public Release Content and Security Review

- Objective: inspect all 116 proposed staging paths for public-release suitability, privacy, provenance, dependencies, and security claims.
- Status: `BLOCKED_PENDING_REMEDIATION_OR_OWNER_DECISION`
- Evidence: all 116 paths exist and belong to approved public manifest classes; all six protected hashes match; knowledge validation and workspace syntax checks pass; no high-confidence secret exposure was found.
- Limitation: `node scripts/generate-release-integrity.mjs --check` reports `ROADMAP.md` mismatched, so release inventory remediation remains required. Live host integration, clean-clone validation, independent legal clearance, and production trust implementation remain outside M22 evidence.
- Authorization: `COMMIT_NOT_AUTHORIZED`. M22 is read-only with respect to Git, staging, commits, pushes, tags, releases, and publication.
- Internal reports: see `12-archive/release-evidence/M22-PUBLIC-CONTENT-REVIEW.md`, `12-archive/release-evidence/M22-SECRET-AND-PRIVACY-REVIEW.md`, `12-archive/release-evidence/M22-SKILL-AND-PROVENANCE-REVIEW.md`, `12-archive/release-evidence/M22-DEPENDENCY-AND-INSTALLATION-REVIEW.md`, `12-archive/release-evidence/M22-SECURITY-CLAIMS-REVIEW.md`, `12-archive/release-evidence/M22-RELEASE-SCOPE-RECONCILIATION.md`, `12-archive/release-evidence/M22-OWNER-DECISIONS-REQUIRED.md`, and `12-archive/release-evidence/M22-END-TO-END-REPORT.md`.

- Historical status: the integrity mismatch was subsequently addressed before the published `v1.2.2` release. M22's blocked status and reports are preserved as evidence of the state at that time; the current candidate still runs the integrity gate.

## M23 v1.2.1 Release Candidate Implementation

- Objective: remediate M22 integrity findings and prepare the exact v1.2.1 release candidate.
- Status: `IN_PROGRESS`
- Scope: preserve the existing published v1.2.0 release, approved distribution scope, exclusions, provenance declarations, and protected skill hashes.
- Evidence: root package and manifest metadata identify the candidate as v1.2.1; the release generator will classify M16-M24 review evidence as internal.
- Limitation: clean-clone reproducibility, exact staged scope, commit, remote synchronization, tag, and GitHub Release remain gates for the authorized workflow.

- Historical status: this section records its original v1.2.1 candidate state. Later v1.2.2 and v1.2.3 releases supersede its candidate status; M24 records the v1.2.3 evidence.

## M24 v1.2.3 Security Hardening and Release

- Objective: apply bounded local Ollama response handling, complete developer documentation, validate the exact public candidate, and publish only after all release gates pass.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Scope: Ollama redirect rejection, 8 MiB response bound, timeout behavior, regression tests, five-workspace README consistency, and synchronized `1.2.3` release metadata. Preserve the owner-approved six Codex/Copilot skills, distribution exclusions, and disabled production trust.
- Evidence: exact v1.2.3 release commit `f066ce9aab2311a9e664990669f6c7ae7e10ceb0` passed clean-clone `npm ci`, all workspace tests, `npm run check`, `npm run validate`, and release-integrity checks; dependency audit found zero vulnerabilities. The 353-test aggregate reported 340 passed, 13 platform-limited skips, and 0 failures. Installed-model Ollama testing and brain status, doctor, index, search, inspect, and benchmark completed. Normal `main` push, annotated `v1.2.3` tag, and GitHub Release were verified.
- Limitations: live Codex/Copilot skill discovery and invocation remain unverified. Symlink tests may be skipped when the host disallows symlink creation. Independent legal clearance remains outside this release evidence.
- Outcome: `v1.2.3` was published from the verified release commit after the required gates passed. Production trust remains disabled; no model downloads or global Ollama configuration changes were made.

## M25 v1.3.0 Read-only Change Review Skill Integration and Release

- Objective: integrate the preserved reusable read-only change review workflow and publish the next appropriate additive skill release after all gates pass.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Scope: owner-authorized first-party `read-only-change-review` Skill v1.0.0, canonical `.agents/skills/` package, byte-identical `.github/skills/` mirror, separate approval record, discovery and integrity validation, README/index/changelog updates, and 1.3.0 package metadata. The preserved `skill-library/` source copy remains excluded. Existing Skills and the historical six-skill approval record remain unchanged.
- Evidence: release commit `8be78f6b2bdf5d66ec7bc48e54a18cdecaaaed17`, annotated `v1.3.0` tag, and verified [GitHub Release](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/v1.3.0). Clean `npm ci`, `npm run check`, `npm run validate`, individual Skill validation, and `npm audit --audit-level=high` passed; the dependency audit found zero vulnerabilities. The aggregate suite reported 353 tests: 340 passed, 13 platform-limited skips, and 0 failures. GitHub source checks confirmed the canonical instruction/metadata and Copilot mirror/metadata are present at the release tag with matching file SHAs.
- Security review: no actionable prompt-injection, unsafe-command, secret, destructive-operation, network-disclosure, dependency, or implicit-approval issue was found in the Skill instructions. The Skill declares no runtime capabilities or dependencies and treats reviewed repository content as untrusted.
- Limitations: live Codex and GitHub Copilot discovery/invocation were not tested; matching repository paths and validation do not establish host runtime compatibility. Thirteen existing platform tests skipped because symlink creation or unreadable-file permission behavior was unavailable. Independent legal rights clearance remains outside this release evidence.
- Outcome: `v1.3.0` was published after the required release gates passed. The existing `v1.2.3` release and tag remain unchanged.

## M26 v1.4.0 Codebase Map Architecture Review Skill Integration and Release

- Objective: add and publish the owner-requested reusable Codebase Map architecture review workflow while preserving the architecture's separate owner and phase gates.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Scope: first-party `codebase-map-architecture-review` Skill v1.0.0, canonical `.agents/skills/` package, byte-identical `.github/skills/` mirror, separate approval/provenance record, discovery and release-integrity validation, documentation updates, and 1.4.0 package metadata. The Skill approval covers only the review workflow.
- Evidence: release commit `bd6b2935d7467c2b19dce8fafc4ff1f0c903284b`, annotated `v1.4.0` tag, and verified [GitHub Release](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/v1.4.0). `npm ci`, `npm run validate`, and `npm audit --audit-level=high` passed; dependency audit found zero vulnerabilities. The full suite reported 353 tests: 340 passed, 13 platform-limited skips, and 0 failures. GitHub checks confirmed both Skill files and metadata at the release tag, with matching canonical and Copilot mirror file SHAs.
- Security and authority: the Skill is review-only, declares no runtime dependencies or required capabilities, and does not bundle the local Codebase Map architecture documents. It does not approve D1, the architecture, Phase 1, or Phase 2.
- Limitations: live Codex and GitHub Copilot discovery/invocation were not tested; repository paths and validation do not establish host runtime compatibility. Thirteen platform tests skipped because symlink creation or unreadable-file permission behavior was unavailable. D1 remains pending formal owner approval, Phase 1 is not approved, and Phase 2 remains unauthorized. Independent legal rights clearance remains outside this release evidence.
- Outcome: `v1.4.0` was published after the required release gates passed. The existing `v1.3.0` and `v1.2.3` releases and tags remain unchanged.

## M27 v1.4.1 Project Setup Syntax Fix and Release

- Objective: fix the parser-breaking literal `\n` suffix in `project:start` and publish a patch release.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Scope: remove the literal suffix from the installer module and its regression test; synchronize root package, lockfile, manifest, changelog, roadmap, and generated public distribution/integrity metadata for v1.4.1.
- Evidence: clean local checkout, `npm ci` (8 packages installed, 0 vulnerabilities), `npm run validate`, and `npm test` passed. The Universal Installer suite reported 92 passed, 2 platform-limited skips, and 0 failures.
- Limitations: live host loading of `agentKnowledgeEngine` remains unverified; symlink tests are skipped when Windows denies symlink creation. No dependency versions changed.
- Outcome: v1.4.1 was published after all release checks passed. Existing v1.4.0 and earlier releases remain unchanged.

## M28 v1.5.0 Interactive 3D Web Engineering Release Candidate

- Objective: prepare the approved interactive 3D Web Engineering skill and release-gate remediation as the next minor release without publishing it.
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Scope: add the canonical Codex skill and byte-identical GitHub Copilot mirror, retain the accepted candidate and approval record, preserve the eight existing approved skills, and synchronize v1.5.0 package, lockfile, manifest, changelog, roadmap, and generated integrity metadata.
- Evidence: focused release-tooling tests passed 38/38; focused approval/inventory tests passed 17 with 1 platform-limited skip; the full suite reported 422 tests, 408 passed, 14 platform-limited skips, and 0 failures. Knowledge validation checked 268 Markdown files; discovery validation confirmed 9 approved skills and matching mirrors. The release inventory contains 316 payload files.
- Limitations: external JSON evidence is unsigned and does not independently authenticate historical output provenance; only fresh fixed-allowlist execution is the local gate. Exact post-commit validation remains required. Live Codex and GitHub Copilot discovery/invocation were not tested.
- Outcome: the local candidate is prepared for separate owner review. No commit, tag, GitHub Release, or publication is part of this milestone.
