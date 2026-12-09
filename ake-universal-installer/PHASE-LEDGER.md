# AKE Universal Installer v1 Phase Ledger

Repository: `https://github.com/EJprogrammer1231/agent-knowledge-engine` (local `origin` and remote main verified).

The current owner request authorizes implementation and release work. The supplied Stage 1D files still label Stage 1D acceptance and Stage 2 authorization as pending, and specify no dependency inventory/predicate or read boundary. The implementation applies the updated owner authorization while keeping those missing read details fail-closed. The existing `universal-installer` package performs unrelated AI-SKILLS setup, synchronization, and local retrieval; it was preserved. A separate `ake-universal-installer/` package was added.

On 2026-12-09, the owner approved a separate interactive `install` command for v1.1.0: ask for project name, existing project folder, and selected agents; preview selected local instruction files; create only after confirmation. The v1.0 `connect` command remains syntax-only. The approved scope and conditions are recorded in `INSTALL-WIZARD-OWNER-APPROVAL-20261209.md` and `INSTALL-WIZARD-DECISION-20261209.md`.

## Phase 0 — Baseline reconstruction

- **Objective:** Identify the production checkout, history, current package behavior, planning baseline, and pre-existing work.
- **Actual implementation:** Confirmed this checkout's README identifies Agent Knowledge Engine and `origin` points to `EJprogrammer1231/agent-knowledge-engine`. Inspected branch/status, root scripts, tags/history, existing installer package, and the five isolated Stage 1D documents.
- **Files changed:** None.
- **Checks and evidence:** `git rev-parse --show-toplevel`, `git remote -v`, `git status --short --branch`, `git log -5`, `git tag --list`, package/README reads. `git ls-remote --tags origin` confirmed the existing version tags through `v1.4.0`; `gh release list` confirmed v1.4.0 was latest before this product release. The namespaced AKE v1.0.0 tag was absent before creation.
- **Security and architecture:** Existing repo includes extensive untracked user work. It was preserved. Existing installer behavior is distinct from the new selection-only AKE CLI.
- **References:** Accepted Stage 1D documents listed in the user request.
- **Limitations:** The first network attempt was blocked by the sandbox; remote metadata was subsequently verified through the approved escalation.
- **Acceptance:** Project identity and local baseline established; pre-existing untracked work remains untouched.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 1 — Selection-only Connect

- **Objective:** Select an absolute source path and optional target using syntax checks only.
- **Actual implementation:** Added `connect()` and CLI parsing in `src/cli.mjs`. It does not resolve or open selected paths. Selection returns `CONNECT_SELECTED` and `DEPENDENCIES_UNKNOWN`; no later-stage runtime status is emitted.
- **Files changed:** `src/cli.mjs`, `test/cli.test.mjs`, `package.json`.
- **Checks and evidence:** Ten focused Node tests pass; syntax check passes; manual CLI invocation with a nonexistent Windows path returned `CONNECT_SELECTED`.
- **Security and architecture:** Only Node built-ins for path syntax and CLI URL detection; no filesystem, child-process, network, package-manager, or project-code access.
- **References:** Superpowers test-first/verification methods; Ponytail standard-library-first minimalism; Fastify examples' readable modules and behavior-focused tests.
- **Limitations:** Syntax acceptance does not establish existence, checkout validity, stable identity, race safety, or permissions.
- **Acceptance:** Required selection statuses and malformed-input rejection are covered; no file inspection occurs.
- **Status:** `PASSED`.

## Phase 2 — Static dependency preflight

- **Objective:** Fail closed for dependency preflight unless both the inventory/predicate and a dependency-specific read boundary are approved.
- **Actual implementation:** `--preflight` returns `PREFLIGHT_INCOMPLETE` + `DEPENDENCIES_UNKNOWN`; no checkout/project file is opened. Other dependency states are not emitted because their approved evidence basis is absent.
- **Files changed:** `src/cli.mjs`, `test/cli.test.mjs`, `README.md`.
- **Checks and evidence:** Focused test asserts the incomplete/unknown result; source review confirms no filesystem or process APIs.
- **Security and architecture:** No npm/npx, scripts, code execution, network, dependency resolution, or project reads.
- **References:** OSV-Scanner static inventory/advisory documentation was consulted only as a boundary reference; no scanner was installed or invoked. Stage 1D status precedence and evidence contract retained.
- **Limitations:** `DEPENDENCIES_VALID`, `DEPENDENCIES_MISSING`, `DEPENDENCIES_PARTIAL`, and `DEPENDENCY_MISMATCH` are not currently reachable. A specific approved inventory/predicate and read boundary remain necessary.
- **Acceptance:** Unknown/incomplete is reported without access when approval evidence is absent.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 3 — Optional host configuration preview

- **Objective:** Honor independent host-specific preview boundaries and avoid unauthorized host configuration access.
- **Actual implementation:** `--host codex|copilot|claude|all` returns `PREFLIGHT_INCOMPLETE` + `HOST_CONFIG_UNSUPPORTED`; omitted host returns `HOST_CONFIG_NOT_REQUESTED`.
- **Files changed:** `src/cli.mjs`, `test/cli.test.mjs`, `README.md`.
- **Checks and evidence:** Focused tests cover unsupported and not-requested results; source review confirms no host file access.
- **Security and architecture:** No global or project host configuration read/write; no instruction-file presence/content inspection.
- **References:** Stage 1D host boundary/status definitions.
- **Limitations:** No host-specific read boundary was available; `HOST_CONFIG_INSPECTED` and `HOST_CONFIG_UNKNOWN` are not reachable.
- **Acceptance:** Requested unsupported preview does not access a file and is reported as incomplete.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 4 — Integration and functional tests

- **Objective:** Verify CLI selection, preflight states, validation, and separation from connection/runtime claims.
- **Actual implementation:** Added focused API and CLI-main tests in the separate package.
- **Files changed:** `test/cli.test.mjs` and package metadata/scripts.
- **Checks and evidence:** `npm test` in this package — 10 passed, 0 failed. Full root `npm test` ran all configured workspaces; other workspaces passed, while `skill-engine/test/skill-engine.test.mjs` had one unrelated stale inventory expectation (`19 !== 18`); symlink-specific tests were skipped where Windows returned `EPERM`. The AKE package is intentionally outside the AI-SKILLS workspace and was tested separately. Root `npm run check` passed. Existing installer baseline `npm test --workspace universal-installer` — 77 passed, 2 skipped, 0 failed.
- **Security and architecture:** No end-to-end host or dependency read test is claimed because no read boundary is approved.
- **References:** Superpowers verification-before-completion and Fastify examples' main-behavior test principle.
- **Limitations:** Full monorepo suite has one unrelated failure in the unchanged skill inventory test; no POSIX runner result is available yet. The failure is outside the new AKE package and cannot be fixed without changing unrelated Codebase Map/AI-SKILLS scope.
- **Acceptance:** Focused AKE behavior and syntax checks pass; full repository regression has the recorded unrelated failure; baseline existing installer passed without modification.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 5 — Security review and hardening

- **Objective:** Review input handling, access boundaries, prohibited execution, and residual path risks.
- **Actual implementation:** Absolute-path syntax and malformed input validation; no selected path resolution, file access, process execution, or network operation.
- **Files changed:** `src/cli.mjs`, `test/cli.test.mjs`, `SECURITY.md`.
- **Checks and evidence:** Ten tests cover missing, relative, drive-relative, NUL, optional target, CLI command, host/preflight, and later-status cases. Static source review found only `node:path` and `node:url` imports.
- **Security and architecture:** No known critical/high issue found in the small syntax-only path. No claims of arbitrary shared-path safety, cross-account isolation, race safety, atomicity, or crash safety.
- **References:** Stage 1C findings, security boundary sections in the Stage 1D documents, OSV-Scanner usage guidance.
- **Limitations:** No privileged experiments, ACL changes, or real dependency/host reads performed. Filesystem identity risks remain outside current capability.
- **Acceptance:** Prohibited access/execution paths are absent and limitations are documented.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 6 — Architecture and code quality review

- **Objective:** Check specification compliance and keep the implementation cohesive and minimal.
- **Actual implementation:** Kept the AKE CLI in a separate package so existing AI-SKILLS Universal Installer commands and documentation remain intact.
- **Files changed:** `ake-universal-installer/` package files.
- **Checks and evidence:** Reviewed CLI input/output contracts, tests, package scripts, docs, and scoped working-tree status.
- **Security and architecture:** No new dependencies or abstraction layers. A separate package has independent tests and documentation.
- **References:** Ponytail minimalism, Fastify readable modules/tests, Superpowers review and verification practice.
- **Limitations:** No independent reviewer session was available; review was performed directly. Integration into the root npm workspaces and distribution-integrity manifest was avoided to keep AI-SKILLS packaging unchanged.
- **Acceptance:** New feature remains scoped and existing installer behavior is untouched.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 7 — CI/CD

- **Objective:** Add maintainable Node-version validation with least privilege.
- **Actual implementation:** Added `.github/workflows/ake-universal-installer.yml` for Node 22/24/26, package metadata, syntax checks, and tests; permissions are `contents: read`; actions are pinned to commit SHAs.
- **Files changed:** `.github/workflows/ake-universal-installer.yml`.
- **Checks and evidence:** GitHub Actions workflow runs `48221292652` and `48221651671` completed successfully for commits `6f79203a7e324115b9fb6c7a98657d9f41f9cd43` and `b5485c21b485da685e54383bffb8c881665e01ba`.
- **Security and architecture:** No secrets, package installation, cache, or write permission is used.
- **References:** GitHub Actions Node.js starter workflow and Node.js documentation.
- **Limitations:** Node 24.21.0 was the only locally available runtime; Node 22/26 validation is evidenced by the successful GitHub matrix run.
- **Acceptance:** Workflow definition covers the declared Node floor and maintained LTS versions with least privilege.
- **Status:** `PASSED`.

## Phase 8 — Documentation and user experience

- **Objective:** Explain install/use, output, inspection behavior, security boundaries, limitations, troubleshooting, development, contribution, license, and release status.
- **Actual implementation:** Added package README, SECURITY, CHANGELOG, release notes, and this phase ledger. After release, updated the repository-root README with AKE v1 commands, scope, status limitations, release links, and version relationship; synchronized its distribution and release-integrity hashes.
- **Files changed:** Package `README.md`, `SECURITY.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `PHASE-LEDGER.md`, root `README.md`, and its two integrity manifests.
- **Checks and evidence:** Documentation reviewed against emitted JSON and CLI behavior; package dry-run lists included files; `node scripts/generate-release-integrity.mjs --check` passed for 281 entries.
- **Security and architecture:** Docs do not claim unsupported host/dependency reads or runtime verification.
- **References:** GitHub repository best practices and the engineering sources listed in the package README.
- **Limitations:** AKE remains a standalone package outside the five root npm workspaces and the AI-SKILLS public distribution payload. The repository description was updated during release publication.
- **Acceptance:** Package docs cover v1 behavior, statuses, limitations, support, troubleshooting, development, contribution, MIT license, changelog, and release instructions.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 9 — Release readiness

- **Objective:** Select package version and validate release content and compatibility.
- **Actual implementation:** Package metadata is `1.0.0`; existing monorepo tags end at `v1.4.0`. Selected product tag `ake-universal-installer-v1.0.0` to keep the new package version distinct from the monorepo version stream. Remote tag history confirmed it was unused.
- **Files changed:** Package metadata, changelog, package README.
- **Checks and evidence:** `npm pack --dry-run --ignore-scripts --cache <temporary-directory>` succeeded and reported package contents; package scripts/tests passed. Remote tags and existing releases were inspected; v1.4.0 remained the latest monorepo release and the namespaced AKE tag was unused.
- **Security and architecture:** The package is dependency-free and has no release asset requiring generated binaries.
- **References:** Git history/tags and GitHub release best practices.
- **Limitations:** Full monorepo release-integrity generation was not run because it enumerates unrelated pre-existing user files. Root `npm run validate` fails before integrity checking due a broken Markdown link in the pre-existing untracked `research/D1-PRIV-design-clarification-revision-20261208.md`; the missing link target is also untracked. Full root `npm test` has an unrelated unchanged assertion expecting 18 skills while the repository inventory reports 19. Neither issue is in this package's scope.
- **Acceptance:** Package metadata, dry-run packaging, remote tag uniqueness, and product-specific CI are verified; unrelated root test/validation failures are recorded and scoped out.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 10 — Git and GitHub release

- **Objective:** Commit, push, tag, publish, and verify the release and repository description.
- **Actual implementation:** Commit `6f79203a7e324115b9fb6c7a98657d9f41f9cd43` added the nine AKE implementation/workflow files; commit `b5485c21b485da685e54383bffb8c881665e01ba` recorded CI/push evidence. Both were pushed normally to `origin/main`. Created and pushed annotated tag `ake-universal-installer-v1.0.0`; published [AKE Universal Installer v1.0.0](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/ake-universal-installer-v1.0.0). Updated the repository description to `Agent Knowledge Engine: reusable engineering knowledge and local setup tools for coding agents.`
- **Files changed:** The nine files listed by the implementation commit; this ledger received a final post-release evidence update.
- **Checks and evidence:** Remote `main` and peeled release tag pointed to `b5485c21b485da685e54383bffb8c881665e01ba`. GitHub Actions runs `48221292652` and `48221651671` succeeded. `gh release view` confirmed published, not draft/prerelease, source `tarballUrl` and `zipballUrl`, and no separately attached assets. `gh release list` kept monorepo `v1.4.0` marked Latest. `gh repo view` confirmed the updated description.
- **Security and architecture:** Only the scoped AKE files were committed. Pre-existing untracked files remain unstaged. No force-push was used. The release uses GitHub-generated source archives; no binary asset was needed.
- **References:** GitHub repository/release workflow documentation.
- **Limitations:** Full root `npm test` has the unrelated inventory-count failure and `npm run validate` stops on the unrelated broken research link recorded in Phase 9. The product-specific CI succeeded.
- **Acceptance:** Remote branch, namespaced tag, GitHub release, source archives, CI results, and repository description have been verified.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 11 — Owner-approved interactive setup expansion

- **Objective:** Add the one-time interactive installation flow the owner expected while keeping Connect behavior separate.
- **Actual implementation:** Added `install`, which prompts for project name, an existing project folder, and one or more of Codex, GitHub Copilot, and Claude Code. It displays exact project-local instruction file paths and contents, asks for confirmation, and creates only the selected files. Existing selected files stop the operation before writes. The supported files are `AGENTS.md`, `.github/copilot-instructions.md`, and `CLAUDE.md`.
- **Files changed:** `src/install.mjs`, `src/install-wizard.mjs`, `src/cli.mjs`, corresponding tests, package metadata, package/root README, security and release docs, and owner approval/decision records.
- **Checks and evidence:** `node --test --test-isolation=none ake-universal-installer/test/cli.test.mjs ake-universal-installer/test/install.test.mjs ake-universal-installer/test/install-wizard.test.mjs` — 20 passed, 0 failed, 0 skipped. `npm run check` in the package passed. An actual PowerShell piped-input smoke check created all three selected files in a temporary project and removed the temporary output afterward.
- **References:** Current official file guidance was checked in [OpenAI Codex's guide](https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide), [GitHub Copilot custom instructions](https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions), and [Claude Code docs](https://code.claude.com/docs/en/overview).
- **Security and architecture:** The command rejects Windows UNC/device paths, symlink/junction directories in the selected project path or `.github` directory, and existing selected files; output files use exclusive create-only opens. It does not write global settings, MCP configuration, dependencies, or AKE knowledge files. It does not install agent applications or verify that an agent loads generated instructions.
- **Limitations:** These checks do not establish race safety, cross-account isolation, atomic multi-file installation, or crash safety. If a later write fails, prior created files/directories are preserved and reported. Use a trusted local project folder. The project directory must already exist. Windows tests created the junction fixtures successfully, so the symlink refusal assertions ran rather than skipped.
- **Acceptance:** Preview, cancellation, confirmation, agent selection, conflict preservation, project-local outputs, symlink/junction refusal, and terminal CLI flow are covered. The existing Connect tests continue to pass.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 12 — v1.1.0 publication

- **Objective:** Publish the setup wizard as a separately versioned AKE release after local and CI validation.
- **Actual implementation:** Committed `50343ad23488f0475649239cf6d1c5c8c94f6b39` (`feat(ake): add interactive project setup`), pushed it normally to `origin/main`, tagged it `ake-universal-installer-v1.1.0`, and published the GitHub release with `RELEASE_NOTES.md`.
- **Checks and evidence:** GitHub Actions run `48227824277` passed all Node 22, 24, and 26 jobs. `gh release view` reports the release published, not draft/prerelease, at `https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/ake-universal-installer-v1.1.0`. `git ls-remote` confirms `origin/main` and the peeled release tag both resolve to `50343ad23488f0475649239cf6d1c5c8c94f6b39`. The release has no separately attached binary assets; GitHub provides source archives.
- **Release state:** `gh release list` marks AKE Universal Installer v1.1.0 as the repository's Latest release. The monorepo's latest versioned release remains v1.4.0 in its own version stream.
- **Limitations:** The workflow completed successfully with GitHub Actions annotations warning that pinned checkout/setup-node actions target Node 20 and are currently being forced to Node 24. This is a CI maintenance item; all jobs passed.
- **Status:** `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Reference repositories consulted

- **Superpowers:** Applied requirements-first, test-first, systematic debugging, review, and verification practices.
- **Ponytail:** Applied minimalism and standard-library-first; no extra runtime dependency.
- **Fastify examples:** Applied readable focused-module and behavior-test principles; Fastify was not added.
- **GitHub Actions starter workflows:** Used Node-version matrix approach and pinned actions.
- **Node.js Release Working Group schedule:** Kept the supported CI matrix on maintained LTS lines instead of the EOL Node 20 line.
- **OSV-Scanner:** Used static package metadata versus execution/matching as a boundary concept; no scanner installed or run.
- **GitHub repository best practices:** Used README, contribution, security, license, and release documentation checklist.

## Final observed checks

- `npm test` in `ake-universal-installer` — 10 passed, 0 failed.
- `npm run check` in `ake-universal-installer` — passed.
- `node src/cli.mjs connect --source 'C:\work\nonexistent-checkout'` — returned `CONNECT_SELECTED` and `DEPENDENCIES_UNKNOWN`.
- `npm pack --dry-run --ignore-scripts --cache <temporary-directory>` — passed; package metadata and included files reported.
- Release notes were prepared in `RELEASE_NOTES.md`; no GitHub release was created.
- `npm test` at repository root — one unrelated skill inventory assertion failed (`19 !== 18`); other workspaces passed, symlink tests skipped for `EPERM`.
- `npm run check` at repository root — passed.
- `npm run validate` at repository root — failed in knowledge validation on broken link `D1-PRIV-privileged-test-authorization-plan-20261208.md` from the pre-existing untracked research note; release-integrity check did not run.
- `npm test --workspace universal-installer` — 77 passed, 2 skipped, 0 failed.
- Initial `git ls-remote --tags origin` attempt was blocked by the sandbox network proxy; the later escalated query succeeded and verified the full remote tag history.
- GitHub Actions runs `48221292652` and `48221651671` — both succeeded.
- `git ls-remote origin refs/heads/main refs/tags/ake-universal-installer-v1.0.0` — main and peeled tag resolve to release commit `b5485c21b485da685e54383bffb8c881665e01ba`.
- `gh release view ake-universal-installer-v1.0.0` — published, no separately attached assets, source archives available.
- `gh repo view EJprogrammer1231/agent-knowledge-engine --json url,description` — confirmed repository URL and updated description.
- `node --test --test-isolation=none ake-universal-installer/test/cli.test.mjs ake-universal-installer/test/install.test.mjs ake-universal-installer/test/install-wizard.test.mjs` — 20 passed, 0 failed.
- `npm run check` in `ake-universal-installer/` — passed for CLI and installer modules.
- Actual `install` CLI smoke check with all three agents — created the previewed files in a temporary directory, then removed that temporary directory.
- `npm pack --dry-run --ignore-scripts --cache <temporary-directory>` — passed for package `ake-universal-installer@1.1.0`, 14 files.
- `node scripts/generate-release-integrity.mjs --check` — passed for all 281 required/optional distribution entries.
- GitHub Actions run `48227824277` — successful for Node 22, 24, and 26.
- `gh release view ake-universal-installer-v1.1.0` — published, not draft/prerelease, with no separately attached assets.
- `git ls-remote origin refs/heads/main refs/tags/ake-universal-installer-v1.1.0 'refs/tags/ake-universal-installer-v1.1.0^{}'` — main and peeled tag resolve to `50343ad23488f0475649239cf6d1c5c8c94f6b39`.
