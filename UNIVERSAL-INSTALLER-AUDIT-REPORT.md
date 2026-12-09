# Universal Installer Audit Report

## Scope and repository state

This report records the repository-root interactive project creation workflow implemented for the Agent Knowledge Engine. It supersedes the earlier proposal for a global `ai-skills` installer, per-project knowledge copies, and explicit `--knowledge-source` paths.

- Repository: `agent-knowledge-engine`, branch `main`.
- Initial HEAD inspected: `4fd960f`.
- The initial worktree contained unrelated untracked project, research, and Codebase Map material. Those files were not edited or staged.
- The new project command is `npm run project:start`, launched from the shared engine checkout after one `npm ci`.
- Node.js 22 or newer is required because the accepted TOML editor dependency requires it.

## Implemented user flow

The installer derives the workspace from its own checkout, asks for a project name and selected agents, and creates or configures a sibling project folder. It does not copy the engine or create an `AI-SKILLS` folder in the generated project.

| Agent | Project configuration | Guidance file |
|---|---|---|
| GitHub Copilot | `.mcp.json` | `.github/copilot-instructions.md` |
| Codex | `.codex/config.toml` | `AGENTS.md` |
| Claude Code | `.mcp.json` | `CLAUDE.md` |

Copilot and Claude share one physical `.mcp.json`. Generated MCP entries invoke the shared checkout's local Knowledge Updater server. The MCP server itself exposes only read tools by default; Codex also receives an explicit read-tool allowlist. Existing unrelated project files and MCP entries are preserved. Existing agent instruction files are preserved. A conflicting `agentKnowledgeEngine` entry requires the exact response `REPLACE` before that named entry is changed.

The command prints a PowerShell `Set-Location` command. The npm child process cannot change its parent PowerShell session directory.

## Safety and compatibility findings

- Project names are restricted to Windows-safe ASCII letters, digits, dots, underscores, and hyphens, reject traversal, reject reserved device names, and cannot end in a dot.
- The installer verifies the shared MCP server file and the pinned TOML editor packages before project writes. Missing dependencies direct the user to run `npm ci` in the engine checkout.
- Existing `.mcp.json` must be valid UTF-8 JSON without comments and without duplicate object keys. Ambiguous or malformed files fail closed.
- Codex TOML is parsed and edited with the accepted `@diaryx/fig@7.0.0` and `@diaryx/fig-toml@7.0.0` packages to preserve unrelated TOML content and comments.
- The installer rejects symbolic links/junctions and non-regular file paths in the inspected engine, project, and configuration paths. Platform-specific junction tests passed in this Windows run; a separate symlink-creation case remains subject to OS permissions.
- New files use exclusive creation. Before a config update, the installer rechecks the file snapshot and reports files already written if a later operation fails. It does not promise rollback, crash safety, cross-account write isolation, or safety from concurrent path replacement.
- A direct npm command cannot change the calling shell directory; no shell profile or global host configuration is modified.
- Configuration output is evidence only that local files were written. Codex, Copilot, and Claude Code host recognition, process startup, tool visibility, and tool invocation were not exercised in live host sessions.
- Stage 1B remains blocked. Cross-account ACL/write exclusion, arbitrary shared-path race safety, universal npm descendant termination, and reversible `node_modules` recovery were not established under the accepted constraints. Unknown or reparse paths fail closed.

## Verification evidence

| Check | Result |
|---|---|
| `npm ci` | Passed; 8 packages added, 14 audited, 0 vulnerabilities reported. |
| `npm run check` | Passed for all five npm workspaces. |
| `node scripts/generate-release-integrity.mjs --check` | Passed; 298 required/optional files verified by SHA-256 and size. |
| `node --test-isolation=none universal-installer/test/project-start.test.mjs` | 15 passed, 0 failed, 0 skipped. |
| Live `npm run project:start` terminal smoke check | Prompt appeared; entering `q` exited successfully without project writes. |
| `npm test` | Failed only in `skill-engine`: inventory expected 18 entries but found 19. The same baseline mismatch was recorded before this implementation. Other workspaces passed; platform-dependent symlink/permission cases were skipped. |
| `npm run validate` | Blocked by a broken Markdown link in the pre-existing untracked `research/D1-PRIV-design-clarification-revision-20261208.md`; that unrelated file was not changed. |

The current full suite reported: Knowledge Updater 34/34; Universal Installer 92 passed and 2 platform skips; Project Bootstrap 129 passed and 11 platform skips; Intelligence Engine 11/11; Skill Engine 88 passed and 1 failed. This report does not count the unrelated Skill Engine baseline mismatch as an installer regression.

## Release status

No host integration was claimed as verified. The full repository test and validation gates remain blocked by the existing Skill Engine count mismatch and the unrelated broken link in untracked research material. Do not publish a release until those repository-wide gates are resolved or explicitly dispositioned by the owner. The scoped project-start tests and syntax checks pass.
