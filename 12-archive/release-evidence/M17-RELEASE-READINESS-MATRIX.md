# M17 - Release Readiness Matrix

| Area | State | Evidence / remaining gate |
|---|---|---|
| Root package | **Complete in dirty candidate** | One root manifest/lock; five workspaces; package and lock lists align |
| Dependency installation | **PASS in isolated snapshot / clean clone blocked** | Offline `npm install` and `npm ci` passed; current committed clone lacks root manifest |
| Tests and checks | **PASS_WITH_LIMITATIONS** | Isolated snapshot: 298 passed, 11 skipped, 0 failed; syntax checks and repository validation passed |
| Distribution completeness | **PASS_WITH_LIMITATIONS** | 176 required, 56 optional, 28 approved Codex-only files; proposed/unapproved engine pilot is separately disclosed; complete only in dirty candidate |
| Public-release safety | **PASS_WITH_LIMITATIONS** | Bounded scan found no known critical credential/MOPA exposure; owner must decide whether to retain proposed pilot content |
| Rights and provenance | **OWNER REVIEW REQUIRED** | Owner/authorship and third-party rights require review; no legal clearance claimed |
| Clean-clone reproducibility | **BLOCKED** | Exact committed remote clone fails `npm install` with `ENOENT` |
| Copilot integration | **NOT LIVE-VERIFIED** | Configuration/guidance only; verify with a compatible host separately |
| Codex integration | **DEFERRED** | Compatible host access unavailable |
| Claude integration | **DEFERRED** | Compatible host access unavailable |
| Production security | **HOLD** | M17 does not establish or alter production trust/security qualification |
| Release authorization | **BLOCKED_PENDING_OWNER_AUTHORIZATION** | A committed candidate is required for actual clean-clone proof; no commit is authorized here |

**Overall:** Not release-ready. Passing dirty-worktree or temporary-copy checks cannot be substituted for a clean clone of the future committed candidate.
