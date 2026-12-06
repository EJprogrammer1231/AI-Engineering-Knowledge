# M18 Commit Authorization Plan

## Authorization

**COMMIT_NOT_AUTHORIZED**

This plan is preparatory only. No path is staged; no commit, push, tag, release, or publication is authorized. Approval of this M18 plan does not authorize a future commit. The owner must explicitly identify the permitted commit scope and the decisions resolved.

## Proposed commit

- Proposed message: `Prepare AI-Engineering-Knowledge v1.2.0 release candidate`
- Candidate baseline: local `main` at `4aabad73d690ba00c807f85aa42c94c84e1d4696`.
- Current source-control delta considered: the 191 initial changed paths plus eight M18 reports and one additive `ROADMAP.md` change, for an expected 200 paths.
- Public distribution baseline: 260 exact M17-selected paths (176 required, 56 optional, 28 Codex-only-approved files), listed with status and rationale in `M18-RELEASE-CANDIDATE-MANIFEST.md`.
- Exclusions: 67 exact M17-excluded paths plus eight M18 owner-review reports from the public payload; see `M18-EXCLUSION-MANIFEST.md`.

## Conditional scope choices

1. **Core candidate:** propose required source, package manifests/lockfile, runtime components, tests, validation, templates/configuration, README, and generated inventory/integrity evidence. The exact files are identified in the release manifest and worktree classification.
2. **Approved Codex-only skills:** include only with the existing exact Codex-compatible approval scope and matching hashes. Do not edit or promote them.
3. **Optional/historical material:** the 56 M17 optional documentation files are not silently assumed required. Owner must confirm whether to preserve the historical M14-M17 evidence and optional audit/onboarding documents in the release.
4. **Proposed sample:** owner must choose retain-as-proposed-sample or exclude. If excluded from distribution, also address current Engine tests and README that depend on the files.
5. **M18 reports:** per the user-selected “show both alternatives” scope, either include all eight as review-history files in a future source commit or keep them review-only and exclude them from that commit. They are classified `NEEDS_OWNER_REVIEW` and excluded from the public payload until the owner decides.
6. **Exclusions:** keep local runtime/indexes, project-specific M10 context, private/machine-specific audit material, M9-M13 owner-decision evidence, and unaccepted real-agent experiments out of the public distribution. Preserve them in the worktree.

## Expected contents and remaining risks

The candidate distribution contains the five npm workspaces, canonical knowledge, Agent Skills within their recorded scopes, Knowledge Brain, Knowledge Updater, Intelligence Engine, Project Bootstrap, MCP/adapters/configuration, templates, docs, tests, and root packaging. The proposed sample and optional historical documents remain owner decisions.

Risks include unverified file-by-file ownership, unresolved source-license boundaries recorded in `M18-RIGHTS-AND-PROVENANCE-REVIEW.md`, the proposed sample's approval status, historical evidence scope, and the lack of clean-clone proof for this uncommitted candidate. A clean clone of current remote `main` was verified to fail root `npm install` because `package.json` is absent.

## Required owner decisions

- Decision A: retain or exclude `read-only-change-review`.
- Decision B: confirm the exact rights/provenance findings and any required exclusions or attributions; no legal clearance is claimed.
- Decision C: confirm public/source-commit scope for required components, optional docs, and historical evidence.
- Choose whether M18 review reports belong in a future source commit.
- Explicitly authorize a future commit by listing the exact approved paths or referencing the finalized manifest revision. General approval of M18 is insufficient.

## Post-authorization validation plan

Only after explicit owner authorization for a specific commit:

1. Verify the commit contains only the owner-approved manifest paths and confirm protected hashes.
2. Clone that exact committed revision into a new temporary directory and verify its SHA.
3. Run `npm ci`, `npm test`, `npm run check`, `npm run validate`, and `npm run integrity -- --check` in that clone.
4. Perform a fresh safety, rights/provenance, and distribution audit for the exact commit.
5. Treat Copilot live verification separately. Codex and Claude remain deferred until access is available; production security remains **HOLD**.

## Final status

`COMMIT_NOT_AUTHORIZED`. Do not stage or execute the proposed commit without a separate explicit owner authorization that fixes the exact scope.
