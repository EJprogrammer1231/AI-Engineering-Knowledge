# M19 End-to-End Report

## Outcome

**M19: PASS_WITH_LIMITATIONS for release-manifest finalization. Release status remains BLOCKED — NOT RELEASE-READY.**

All current files are classified, owner decisions about the proposed sample and rights declaration were applied, protected hashes match, the proposed public payload excludes prohibited/internal content, and the final payload snapshot passed installation and validation. No Git publishing action was taken.

## Git state

- Initial M19 status: 200 changed paths, 27 modified and 173 untracked, no staged paths (recorded before creating the eight M19 reports).
- Final status: 208 changed paths, 27 modified and 181 untracked, 0 staged.
- Branch/HEAD/local origin/main: `main` / `4aabad73d690ba00c807f85aa42c94c84e1d4696` / `4aabad73d690ba00c807f85aa42c94c84e1d4696`.
- No stage, commit, push, tag, release, or publication.

## Final candidate evidence

- Exact included public payload: 242 paths (174 required, 40 optional, 28 approved Codex-only).
- Exact exclusions: 101; zero MOPA and zero secret/sensitive classifications; 32 owner-review paths.
- Protected five approved skills and approval-record SHA-256 values match M17 baseline.
- Offline isolated snapshot: install and ci passed with scripts disabled; tests 298 passed, 11 skipped, 0 failed; check, validate, and integrity passed.
- Proposed skill excluded; four owner-confirmed researched skills remain under their existing Codex-only scope.
- Root uses five npm workspaces and one lockfile; only external runtime dependency is canonicalize@2.1.0, Apache-2.0.

## Reports

- [M19-FINAL-RELEASE-MANIFEST.md](./M19-FINAL-RELEASE-MANIFEST.md)
- [M19-FINAL-EXCLUSION-MANIFEST.md](./M19-FINAL-EXCLUSION-MANIFEST.md)
- [M19-HISTORICAL-EVIDENCE-CLASSIFICATION.md](./M19-HISTORICAL-EVIDENCE-CLASSIFICATION.md)
- [M19-PUBLIC-PAYLOAD-VALIDATION.md](./M19-PUBLIC-PAYLOAD-VALIDATION.md)
- [M19-PROTECTED-CONTENT-INTEGRITY.md](./M19-PROTECTED-CONTENT-INTEGRITY.md)
- [M19-ROOT-PACKAGING-REVIEW.md](./M19-ROOT-PACKAGING-REVIEW.md)
- [M19-PRE-COMMIT-VALIDATION.md](./M19-PRE-COMMIT-VALIDATION.md)

## Limitations and owner gate

This is not a clean Git clone: local HEAD and `origin/main` remain the old committed revision, which lacks the root package. A future committed revision must be tested from a real fresh clone. Owner-declared rights are not independent legal clearance. Copilot live verification remains separate; Codex and Claude are deferred; production security remains **HOLD**.

**Authorization:** `COMMIT_NOT_AUTHORIZED`. Proposed message: `Prepare AI-Engineering-Knowledge v1.2.0 release candidate`. Any later commit requires explicit authorization identifying the exact scope.
