# M18 End-to-End Report

## Outcome

Prepared a conditional release-candidate owner-review package. M18 preparation is **PASS_WITH_LIMITATIONS**: all changed paths are classified and the manifests are reviewable. The release candidate remains **BLOCKED_PENDING_OWNER_REVIEW** because Decision A, rights/provenance review, optional historical scope, and M18 report disposition are unresolved. **COMMIT_NOT_AUTHORIZED.**

## Git baseline and final state

- Initial branch: `main`.
- Initial local HEAD and `origin/main`: `4aabad73d690ba00c807f85aa42c94c84e1d4696`.
- Remote branches observed: `main` only.
- Initial status: 191 paths (26 modified tracked and 165 untracked); no staged paths.
- Final M18 status: 200 paths (27 modified tracked and 173 untracked); no staged paths. Relative to the recorded baseline, the increase is eight new M18 reports and one additive roadmap edit.
- The 191 initial paths were preserved. M16/M17 evidence and all protected files remain present. No reset, clean, checkout, blanket revert, or staging operation was used.

## Classification and manifests

- Worktree classification: 200 path rows with Git state, M18 category, current distribution class, proposed action, root-install/runtime/reproducibility status, owner-review flag, and rationale.
- Initial categories total 200 paths: 25 release-candidate source; 50 required documentation; 15 tests/validation; 2 templates/configuration; 6 generated inventory/integrity; 63 historical milestone evidence; 11 local runtime/machine-specific; 4 sensitive/project-specific; 14 unrelated experiments; 10 uncertain/owner decision.
- Proposed distribution baseline: 260 exact files (176 required, 56 optional, 28 approved Codex-only). M17-excluded inventory: 67 paths. The eight M18 reports are additional owner-review-only files, not public distribution approval.
- Proposed commit scope is conditional; optional/history, the sample, and M18 report disposition are explicitly left for the owner.

## Protected content

All five protected approved skill file hashes and `06-audit/APPROVED-CODEX-SKILLS-20261206.json` match the available M17 distribution-manifest hashes. No skill was modified or promoted. The `responsive-overflow-evidence-review` identifier appears only in historical M15/test references, not as a canonical skill or M17 distribution entry.

No MOPA files/dependencies, private credentials, production keys, or trust state were introduced. The proposed sample remains `proposed`/unapproved. Rights and provenance remain subject to owner review; no legal clearance is claimed.

## Reproducibility evidence

M17's exact evidence is retained and was not re-run expensively: five workspaces and root lock aligned; isolated public distribution snapshot passed offline `npm install` and `npm ci`; `npm test` had 298 passed, 11 skipped, 0 failed; `npm run check`, `npm run validate`, and integrity verification passed. That snapshot was not a Git clone.

The exact committed remote revision remains `4aabad73d690ba00c807f85aa42c94c84e1d4696`, lacks root `package.json`, and was observed to fail `npm install` with `ENOENT`. No clean-clone installation of the uncommitted M18 candidate is claimed.

## M18 verification performed

- `node skill-engine/src/cli.mjs validate --skill skill-library/skills/read-only-change-review` — PASS; metadata and content digest validate, while lifecycle/approval remain proposed and unapproved.
- SHA-256 comparisons against the M17 distribution-manifest baseline for the five protected skill files and approval record — PASS; all six hashes match.
- `npm run integrity` — PASS; regenerated the inventory with 176 required and 56 optional files. M18 reports are classified `NEEDS_OWNER_REVIEW` and omitted from the public integrity payload.
- `npm run validate` — PASS; knowledge validation checked 217 Markdown files; Agent Skill discovery validation passed; all workspace `check` scripts passed; final integrity check verified 259 required/optional file hashes and sizes.
- The discovery validator now checks that `NEEDS_OWNER_REVIEW` inventory entries are absent from the actual release file list rather than rejecting their presence in the complete classification manifest.
- M18 did not rerun installation or the full test suite. M17's isolated snapshot evidence is retained above and is not represented as a clean Git clone.

## Reports and roadmap

- `M18-WORKTREE-CLASSIFICATION.md`
- `M18-RELEASE-CANDIDATE-MANIFEST.md`
- `M18-EXCLUSION-MANIFEST.md`
- `M18-SKILL-SAMPLE-OWNER-REVIEW.md`
- `M18-RIGHTS-AND-PROVENANCE-REVIEW.md`
- `M18-PROTECTED-CONTENT-INTEGRITY.md`
- `M18-COMMIT-AUTHORIZATION-PLAN.md`
- `M18-END-TO-END-REPORT.md`
- `ROADMAP.md` was updated additively; prior release status remains intact.
- `scripts/generate-release-integrity.mjs` and `scripts/validate-agent-skill-discovery.mjs` were updated to classify owner-review reports and validate their exclusion from the actual public release inventory.
- `06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json` and `RELEASE-INTEGRITY-MANIFEST.json` were regenerated from the candidate worktree.

## Remaining owner actions

1. Choose whether to retain or exclude the proposed sample.
2. Review rights/provenance items and confirm original-material ownership for exact scope.
3. Choose whether historical/optional evidence belongs in the candidate.
4. Choose whether M18 reports are source-commit history or remain review-only.
5. Provide separate explicit authorization for exact commit paths before any staging/commit.

No commit, push, tag, release, or publication occurred. Production security remains **HOLD**.
