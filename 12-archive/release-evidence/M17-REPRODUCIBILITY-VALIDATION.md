# M17 - Reproducibility Validation

## Revision identity

- Repository: `EJprogrammer1231/AI-Engineering-Knowledge`
- Local branch: `main`
- Local committed HEAD: `4aabad73d690ba00c807f85aa42c94c84e1d4696`
- Remote `main` observed via `git ls-remote`: same SHA

## Required revision distinctions

| Target | Observed state | Result |
|---|---|---|
| 1. Exact remote committed revision | A fresh shallow Git clone checked out `4aabad73d690ba00c807f85aa42c94c84e1d4696`; root `package.json` absent | Re-run in this milestone: `npm install` failed with `ENOENT`, exit `-4058` |
| 2. Current local committed HEAD | Same SHA as remote `main`; root package is absent from that commit | Not installable from the committed revision |
| 3. Dirty candidate worktree | Root manifests, workspace updates, and reports are uncommitted/pre-existing or M17 worktree content | Not a clean clone |
| 4. Temporary dirty-candidate snapshot | Candidate files copied to an isolated temporary directory for package validation | Record final commands and results below |
| 5. Future committed release candidate | No commit, tag, or publication was created | Not available; clean-clone success cannot be claimed |

The initial root test run in the dirty worktree passed 298 tests, skipped 11 platform-limited tests, and had zero failures. `npm run check` passed. These results do not prove clean-clone installation.

## Isolated public distribution snapshot results

The isolated snapshot copied exactly the 260 files classified as required, optional, or approved Codex-only distribution files. It contained no excluded files, `.git` metadata, or pre-existing `node_modules`. It is a snapshot of the dirty candidate distribution, not a Git clone or an exact snapshot of all files in the dirty worktree.

| Command | Result |
|---|---|
| `npm install --offline --ignore-scripts --no-audit` | PASS; 6 packages added (five workspaces plus the one locked dependency) |
| `npm ci --offline --ignore-scripts --no-audit` | PASS; clean install repeated from the root lockfile |
| `npm test` | PASS; 298 passed, 11 skipped, 0 failed (309 total) |
| `npm run check` | PASS |
| `npm run validate` | PASS; 34 indexed Markdown references, 161 Markdown files checked, 7 classified skills, 5 Codex-only skills, 0 Copilot skill paths |
| `npm run integrity -- --check` | PASS; 259 required/optional file hashes and sizes verified |

Install commands ran in offline mode with scripts disabled; no package lifecycle scripts ran and no software/model downloads occurred.

`npm run integrity` was run separately in the full dirty candidate worktree because that command regenerates the whole worktree classification and inventory. It generated 176 required and 56 optional entries; the subsequent worktree `npm run integrity -- --check` passed with 259 selected hashes/sizes verified.

Before report correction and inventory regeneration, the worktree and a preliminary fixture integrity check failed on the stale hash for `M17-DISTRIBUTION-COMPLETENESS-REPORT.md`. After correcting the report, regenerating the worktree inventory, and recreating the distribution snapshot, the checks above passed. The earlier isolated attempt had eight Skill Engine test failures before `canonicalize` was declared by its importing workspace; that dependency-scope correction was present in the candidate before this validation.

## Status

**BLOCKED_PENDING_OWNER_AUTHORIZATION** for verification of a future committed candidate. M17 makes no commit or release to bypass this gate.
