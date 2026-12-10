# Changelog

## Unreleased

## 1.5.0 - Interactive 3D Web Engineering Skill

- Add the owner-approved `interactive-3d-web-engineering` skill with canonical Codex and byte-identical GitHub Copilot packages, source references, evaluation notes, and a separate approval record.
- Preserve the eight previously approved skills with baseline enforcement; reject unregistered symlink entries during host discovery.
- Add runner-owned validation results and a non-circular post-commit evidence workflow that requires a fresh run of the fixed validation allowlist.
- Clarify that external JSON validation evidence is unsigned and does not independently authenticate historical output provenance; fresh-run verification is the local gate.
- Make generated agent instructions point to the sibling Agent Knowledge Engine checkout and require reading its operating guidance and knowledge-updater skill before nontrivial work.
- Require task-focused knowledge retrieval before planning or implementation, with a local CLI fallback when MCP tools are unavailable; preserve existing project-owned instruction files.
- Live Codex and GitHub Copilot discovery/invocation remain unverified. Exact post-commit validation and separate owner authorization remain required before publication.

## 1.4.1 - Project Setup Syntax Fix

- Remove trailing literal `\n` characters from the shared project setup module and its regression test, which prevented both from parsing.
- Keep the existing generated project configuration and supported-agent behavior unchanged.

## 1.4.0 - Codebase Map Architecture Review Skill

- Add a reusable, review-only Skill for evaluating codebase map and source-index architecture proposals across source identity, containment, parser boundaries, cache integrity, freshness, query contracts, and acceptance evidence.
- Preserve owner and phase gates: the Skill does not approve the Codebase Map ADR, D1, Phase 1, or Phase 2.
- Add a separate approval/provenance record and byte-identical Codex and GitHub Copilot discovery packages.
- Update inventory, discovery, distribution, documentation, and package metadata for v1.4.0.
- Live Codex and Copilot discovery/invocation are not claimed as verified for this release.

## 1.3.0 - Read-only Change Review Skill

- Promote the owner-authorized, first-party `read-only-change-review` workflow to an approved Agent Skill with a canonical Codex path and byte-identical GitHub Copilot mirror.
- Record this approval separately from the original six-skill approval history; preserve the source copy as an explicit internal exclusion.
- Add untrusted-content and prompt-injection boundaries to the skill instructions.
- Add discovery, metadata, content-hash, and mirror-parity validation; version this backward-compatible Skill addition as 1.3.0.
- Codex and Copilot live discovery/invocation are not claimed as verified for this release.

## 1.2.3 - Local Provider Hardening and Release Documentation

- Hardened Ollama HTTP requests against redirects, unbounded responses, and stalled requests; added focused regression coverage.
- Corrected the Skill Engine inventory test to match the owner's six approved skills and retained sample exclusion.
- Completed root and package onboarding for all five workspaces, local brain and Ollama workflows, authorization boundaries, and runtime-state behavior.
- Recorded that Codex and Copilot host discovery/invocation remain unverified.
- Preserved the disabled production trust policy, explicit synchronization approval, and existing distribution exclusions.
- Reconciled package, lockfile, distribution, and release-integrity metadata for version 1.2.3. Publication status is recorded on GitHub Releases.

## 1.2.2 - GitHub Copilot Skills, Installer, and Integrity Remediation

- Approved six additional Agent Skills for GitHub Copilot as well as Codex-compatible agents, and added complete `.github/skills/` mirrors.
- Added validation that Copilot mirrors have the same files and bytes as their canonical `.agents/skills/` sources.
- Updated the Universal Skills Engine inventory to recognize approved mirrors without flagging them as duplicate or unapproved skills.
- Rewrote the root README for simpler setup, clearer package descriptions, and accurate host-support limitations.
- Updated current repository metadata and provenance documentation.

- Hardened destination handling for exclusive creation, atomic replacement, final identity/content verification, and temporary-file cleanup.
- Strengthened commit-enabled synchronization with exact staged-path and staged-blob verification.
- Added explicit NUL-delimited Git index handling and regression coverage for filenames containing spaces.
- Preserved lifecycle owner approval, Codex-only AGENTS composition, and read-only brain status behavior.
- Restored and verified clean workspace dependency installation with `npm ci`.
- Fixed candidate distribution integrity classification and regenerated the candidate release inventory.
- Preserved the published `v1.2.1` release, protected skill hashes, approval record, and distribution exclusions.

## 1.2.1 - Release Candidate Remediation

- Reconcile the release-integrity generator with the complete M16-M24 internal-review exclusion boundary.
- Update candidate-facing package and distribution metadata to `1.2.1`.
- Preserve the existing published `v1.2.0` release and historical changelog evidence.
- Remain subject to clean-clone validation, exact scope review, protected-hash verification, and final release gate confirmation.
- Make no new production-trust, agent-discovery, legal-clearance, or hardware-backed-security claim.

## 1.2.0 - M17 Release Candidate Assembly (unreleased)

- Added the Universal Skills Engine as a fifth root npm workspace so aggregate tests and syntax checks cover its module.
- Scoped the existing `canonicalize` dependency to the Universal Skills Engine, where RFC 8785 canonical JSON is used for trust/signature verification; no other external runtime dependency is declared.
- Prepared M17 distribution, safety, dependency, onboarding, reproducibility, and readiness evidence.
- The candidate remains uncommitted. The current remote/local committed HEAD still lacks root package files; no clean-clone install or release-ready claim is made.
- No production trust state, approval record, protected skill, MOPA material, or external host configuration was changed.

## 1.2.0 - M16 Distribution and Reproducibility Audit

- Added the complete M16 distribution, M10 integrity, public-safety, dependency, clean-clone, onboarding, readiness, and end-to-end reports.
- Resolved the M10 integrity blocker by explicitly excluding project-specific M10 prototype context.
- Added an M16 integrity regression test and retained fail-closed handling for unknown distribution files.
- Verified dirty-candidate npm install, aggregate tests, syntax checks, repository validation, and skill-engine tests.
- Documented exact remote/local HEAD clean-clone failure: the revision lacks root `package.json`, so `npm install` is blocked.
- Added no release commit, push, publication, production key, trust root, or global configuration change.

## 1.2.0 - M15 Live Copilot Validation Readiness

- Added M15 environment, discovery, invocation, workflow, proposal, update, isolation, gap, and acceptance reports.
- Added focused M15 lifecycle tests for proposal isolation, duplicate detection, dry-run distribution, same-version modified content, tampered metadata, and downgrade protection.
- Updated lifecycle update planning to emit explicit same-version modified-content and tampered-metadata rejection codes.
- Recorded live GitHub Copilot discovery and Agent Mode invocation as blocked because no Copilot extension/build was identifiable in the audited environment.
- Production governance, approved skills, and project-private context remain unchanged.

## 1.2.0 - Roadmap Completion and Guarded Synchronization

- Added guarded knowledge sync planning, privacy filtering, explicit authorization, commit, push, rollback, and verification commands.
- Added live agent command verification and preserved unavailable/unverified states without false integration claims.
- Added the provider-agnostic Intelligence Engine lifecycle, source recommendation, adaptive freshness, gap detection, prioritization, and owner-approval blocking.
- Added synthetic end-to-end project workflow and Git sync/rollback tests.
- Retained the Change Risk Classification policy as owner-decision blocked until an explicit policy is selected.

## 1.1.0 - Universal Installer and Governance Expansion

- Added an explicit-confirmation Universal Installer for sibling AI-SKILLS workspace setup and subsequent-project connections.
- Added coding-agent discovery for Codex, GitHub Copilot, and Claude with unverified integration states reported separately.
- Added a provider-agnostic roadmap and implementation status for Intelligence Expansion.
- Preserved existing project files and knowledge-copy files during setup.
- Expanded evidence-gated knowledge capture, scope filtering, conflict handling, and rollback coverage.
- Rebuilt the release integrity manifest and verified excluded-material cleanliness.
- Remains candidate-host compatible; five candidate Agent Skills are not promoted by inclusion.

## 1.0.0 - Initial Public Release

- Initial public release.
