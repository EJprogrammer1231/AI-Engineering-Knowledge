# M22 Release Scope Reconciliation

**Status:** BLOCKED_PENDING_REMEDIATION_OR_OWNER_DECISION

## Exact scope

- Proposed staging paths: 116
- Existing owner-approved public distribution scope: 242 paths
- M20 exclusion baseline: 107 paths
- M16-M21 internal reports: retained as excluded
- `read-only-change-review`: absent
- Protected skill paths: present only in the owner-approved five-skill scope

All 116 staging paths exist and every path belongs to an approved public manifest class in the public-distribution manifest. No staging-list path is in an explicit M16-M21 exclusion or private/runtime class.

## Integrity mismatch

`node scripts/generate-release-integrity.mjs --check` returned a mismatch for `ROADMAP.md`. This requires an integrity-manifest correction after the roadmap is finalized, or restoration of the roadmap to the exact recorded manifest state.

The mismatch is not evidence of secret exposure or protected-skill tampering. It is an unresolved release inventory/content mismatch.

## Git and index state

No staging, commit, push, tag, release, or publication operation occurred. The preexisting working tree remains modified/untracked. M22 reports and the additive roadmap section are documentation changes only.
