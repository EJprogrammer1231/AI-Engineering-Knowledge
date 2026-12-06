# M19 Pre-Commit Validation

## Authorization

`COMMIT_NOT_AUTHORIZED`

No path was staged. No commit, push, tag, release, or publication occurred. The proposed message and manifest are preparatory only; a separate owner authorization must identify the exact permitted change scope.

## Worktree state and candidate counts

| Measure | Observed |
|---|---:|
| Initial M19 changed paths (before the eight M19 reports) | 200 |
| Final changed paths | 208 |
| Modified tracked paths | 27 |
| New/untracked paths | 181 |
| Staged paths | 0 |
| Public release payload paths | 242 |
| Public paths currently modified or untracked | 116 |
| Excluded paths currently modified or untracked | 92 |
| Excluded internal M16-M19 milestone reports | 32 |
| Remaining unclassified files | 0 |

The M19 start state was branch `main`, HEAD `4aabad73d690ba00c807f85aa42c94c84e1d4696`, and local `origin/main` `4aabad73d690ba00c807f85aa42c94c84e1d4696`. The final status remains the same branch and HEAD. The public release payload count includes unchanged files already present in the repository as well as current changes; it is not the number of paths to stage.

## Proposed exact future scope

- Release payload: exactly 242 paths enumerated in [M19-FINAL-RELEASE-MANIFEST.md](./M19-FINAL-RELEASE-MANIFEST.md).
- Exact public exclusions: 101 paths enumerated in [M19-FINAL-EXCLUSION-MANIFEST.md](./M19-FINAL-EXCLUSION-MANIFEST.md).
- Current dirty path delta: include only paths marked public in the final manifest and explicitly authorized by the owner; do not stage all worktree changes.
- Keep all M16-M19 milestone reports and all other classified exclusions out of the public distribution. M18 report source-commit inclusion is recommended to remain internal but still requires explicit owner scope confirmation.
- Proposed commit message: `Prepare AI-Engineering-Knowledge v1.2.0 release candidate`.
- Expected content: root npm workspace and lockfile, five workspace packages, canonical knowledge, approved Codex-compatible Agent Skills, integrations/adapters, templates, tests, onboarding, public inventory, and integrity manifest.

## Owner decisions and risks

- Proposed skill: resolved by owner to exclude `read-only-change-review`; it remains proposed/unapproved internally.
- Rights/provenance: owner declaration covers original content and the four researched skills; no independent legal clearance is claimed.
- Historical evidence: keep M16-M19 reports internal; owner must confirm exact source-commit scope, including the M18 review-only reports.
- Clean clone: not achieved for this uncommitted candidate. The exact committed HEAD lacks root `package.json`.
- Integrations: Copilot live verification is separate; Codex and Claude are deferred; production security stays **HOLD**.

## Required post-authorization validation

Only after explicit authorization for exact paths: create the authorized commit; clone that exact commit into a fresh temporary directory and verify its SHA; run `npm install`, `npm ci`, `npm test`, `npm run check`, `npm run validate`, and `npm run integrity -- --check`; verify no unauthorized or excluded paths entered the commit; and report live host checks separately. Do not treat a dirty payload snapshot as a clean clone.
