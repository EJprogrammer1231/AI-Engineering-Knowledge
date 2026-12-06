# M17 - End-to-End Report

## Outcome

Prepared a reproducible root npm workspace in the dirty candidate and assembled release, safety, onboarding, dependency, and reproducibility evidence. The candidate is not release-ready because the exact committed revision still lacks the root package and no commit was authorized.

## Initial Git state

- Branch: `main`
- Local HEAD and remote `main`: `4aabad73d690ba00c807f85aa42c94c84e1d4696`
- Initial `git status --short --untracked-files=all` contained 191 paths: 26 modified tracked files and 165 untracked files; no staged paths were shown.
- Root `package.json` and `package-lock.json` were already untracked before M17.
- Five protected Codex-only skills were already modified, and their approval record was already untracked before M17. M17 did not edit those files or record.
- All pre-existing changes were preserved. M16 report files remain unchanged.

## Changes for M17

- The root package, lockfile, workspace manifests, README onboarding, changelog entry, and M17 reports were already present in the dirty candidate at task start; they were inspected rather than recreated.
- Corrected the M17 completeness, safety, reproducibility, and end-to-end evidence to disclose the proposed/unapproved engine pilot and actual isolated-check outcomes. The public README and changelog were reviewed and already accurately distinguish candidate files from the current committed revision.
- The root package uses five workspaces and scopes `canonicalize` to the Universal Skills Engine; no root runtime dependency is declared.
- No commit, push, tag, release, or publication was made. No production trust state, global settings, PC-BUILDER content, protected skill file, or approval record was changed.

## Observed checks

- Fresh shallow clone of remote `main`: SHA `4aabad73d690ba00c807f85aa42c94c84e1d4696`, no root package; exact `npm install` failed `ENOENT`, exit `-4058`.
- In the isolated public distribution snapshot (260 files, no excluded files, `.git`, or inherited `node_modules`), offline `npm install` and `npm ci` each added six packages; `npm test` passed 298, skipped 11, failed 0; `npm run check`, `npm run validate`, and `npm run integrity -- --check` passed.
- Before regenerating inventories after report edits, an integrity check failed on the stale M17 completeness-report hash; `npm run integrity` then generated 176 required and 56 optional entries, and the worktree integrity check passed.
- Selected-file safety scan: no high-confidence key/token patterns, home-path patterns, MOPA/PC-BUILDER paths, or selected runtime artifacts. The proposed `read-only-change-review` skill remains included as explicitly unapproved engine pilot content and is an owner-review item.
- Exact per-command results and revision distinctions are recorded in [M17-REPRODUCIBILITY-VALIDATION.md](./M17-REPRODUCIBILITY-VALIDATION.md).

## Final Git status

Final `git status --short --untracked-files=all` remains dirty with the same 191 paths present initially: 26 modified tracked paths and 165 untracked paths, with no staged paths. M17 reports and generated manifests remain uncommitted; no pre-existing file was deleted, staged, or reverted.

## Exit assessment

- Candidate package architecture: **complete**.
- Dirty worktree and isolated-copy checks: **report observed results; not clean-clone proof**.
- Actual clean-clone install against current remote HEAD: **failed as expected**.
- Future committed release candidate clean-clone check: **BLOCKED_PENDING_OWNER_AUTHORIZATION**.
- Copilot: separate live verification required.
- Codex and Claude: deferred until compatible access is available.
- Production security: **HOLD**.

## M18 recommendation

After separate owner authorization, commit the reviewed candidate without changing protected skill scope or M16 history; clone that exact commit into a fresh directory; run root `npm ci`, `npm test`, `npm run check`, `npm run validate`, and `npm run integrity -- --check`; then obtain independent rights/provenance and secret review and separate live Copilot verification. Reassess Codex/Claude only when access is available. Do not treat this uncommitted candidate as released.
