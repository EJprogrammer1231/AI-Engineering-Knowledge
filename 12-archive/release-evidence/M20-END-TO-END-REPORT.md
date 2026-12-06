# M20 End-to-End Report

## Outcome

**M20: PASS_WITH_LIMITATIONS for final commit-scope verification. Release remains BLOCKED - NOT RELEASE-READY.**

The M19 242-included/101-excluded scope reconciles with no path or status discrepancy. All six protected hashes match; root packaging consistency passes; six M20 reports are classified as internal-only without changing M19 historical counts. No Git authorization boundary was crossed.

## Initial and final Git state

- Initial: branch main, HEAD 4aabad73d690ba00c807f85aa42c94c84e1d4696, origin/main 4aabad73d690ba00c807f85aa42c94c84e1d4696; 208 changed paths (27 modified tracked, 181 untracked), 0 staged.
- Final preview after adding the six internal M20 reports: 214 changed paths (27 modified tracked, 187 untracked), 0 staged, no deletions/renames.
- Remote refs observed: origin/HEAD -> origin/main; origin/main 4aabad73d690ba00c807f85aa42c94c84e1d4696.
- Final authorization state: COMMIT_NOT_AUTHORIZED.

## Counts and scope

- Owner-confirmed public payload: 242 exact paths (174 required, 40 optional, 28 Codex-only paths across five identities).
- Historical M19 exclusions: 101 exact paths.
- Current refreshed inventory: 349 regular files = 242 included + 107 excluded; the six additional exclusions are M20 reports. M19's historical 242/101 manifests remain intact.
- 32 M16-M19 reports remain internal; all six M20 reports are internal.
- Hypothetical stage list: 116 changed included paths, enumerated in [M20-EXACT-COMMIT-PREVIEW.md](./M20-EXACT-COMMIT-PREVIEW.md).

## Protected content and package

- Five approved skill hashes and approval-record hash: all MATCH. Full expected/actual values: [M20-PROTECTED-CONTENT-VERIFICATION.md](./M20-PROTECTED-CONTENT-VERIFICATION.md).
- Five npm workspaces, lockfile v3, required root scripts, and canonicalize@2.1.0 ownership/license metadata: verified. Details: [M20-PACKAGING-CONSISTENCY-REPORT.md](./M20-PACKAGING-CONSISTENCY-REPORT.md).
- M19 install/CI and test evidence reused: offline npm install / npm ci pass in the isolated 242-path snapshot; tests 298 passed, 11 skipped, 0 failed; check/validate/integrity passed. M20 did not rerun installs/tests because runtime packages were unchanged.

## Limitations and next action

- The exact committed HEAD is still 4aabad73d690ba00c807f85aa42c94c84e1d4696, matching origin/main; it predates the root package. The dirty candidate has not been cloned from a committed revision.
- No commit, push, tag, release, or publication occurred. The proposed message remains Prepare AI-Engineering-Knowledge v1.2.0 release candidate.
- Required next owner action: separately authorize the exact proposed stage paths (or provide corrections). Only then can a commit and fresh local clone of that commit be validated.
- Copilot live integration requires separate verification; Codex/Claude are deferred; production security remains HOLD. Owner rights/provenance declarations are not independent legal clearance.

## Reports

- [M20-FINAL-SCOPE-RECONCILIATION.md](./M20-FINAL-SCOPE-RECONCILIATION.md)
- [M20-PROTECTED-CONTENT-VERIFICATION.md](./M20-PROTECTED-CONTENT-VERIFICATION.md)
- [M20-PACKAGING-CONSISTENCY-REPORT.md](./M20-PACKAGING-CONSISTENCY-REPORT.md)
- [M20-EXACT-COMMIT-PREVIEW.md](./M20-EXACT-COMMIT-PREVIEW.md)
- [M20-POST-COMMIT-VALIDATION-PLAN.md](./M20-POST-COMMIT-VALIDATION-PLAN.md)
