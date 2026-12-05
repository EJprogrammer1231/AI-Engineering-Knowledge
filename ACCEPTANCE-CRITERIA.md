# Universal Installer Acceptance Criteria

## Phase 0-1 Acceptance

- Repository architecture and existing installer modules are identified.
- Actual tests and command behavior are recorded.
- Working and missing capabilities are distinguished.
- No runtime code is changed during the audit.
- Phase 2 can proceed only after owner authorization of protected operations.

## Phase 2

- A clean Windows host can install from a pinned, integrity-verified artifact.
- Repeat installation is idempotent.
- `ai-skills --version` works from a directory outside the repository.
- PATH changes are preserved and reversible.
- Rollback recovers the previous valid installation.

## Phase 3

- Existing projects are connected without overwriting project files.
- Empty directories are handled explicitly.
- Duplicate projects are not registered twice.
- Unsafe nested and traversal targets are rejected.

## Phase 4

- Detection markers and confidence scores are covered by a Windows test matrix.
- Low-confidence detection requires confirmation.
- Monorepo support can be added without changing core contracts.

## Phase 5

- Project-local knowledge is isolated.
- Existing managed and user files are preserved.
- Modified-file conflicts are reported.
- Backups and rollback produce exact prior state.

## Phase 6

- Codex MCP registration is authorized and backed up.
- MCP tool discovery succeeds.
- A Codex query retrieves a known AI-SKILLS document.
- No integration is marked verified without this live evidence.

## Project Isolation Acceptance

Two project setups must produce separate context and knowledge copies. Private context from one project must not appear in the other project or in reusable knowledge.

## Release Acceptance

A release can be marked ready only after source evidence, tests, Windows validation, security checks, rollback evidence, known limitations, and owner review are complete.
