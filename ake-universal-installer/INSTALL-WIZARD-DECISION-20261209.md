# Decision — Interactive Project Setup Wizard

- **Status:** Approved by owner on 2026-12-09
- **Scope:** AKE Universal Installer v1.1.0

## Context

AKE Universal Installer v1.0.0 only accepted source and optional target paths for syntax-only Connect selection. The owner clarified that installation should ask for the project name and selected AI agents, preview the project-local files, and create them after confirmation.

## Decision

Add a separate interactive `install` command. It targets an existing project directory and supports three instruction-file conventions:

| Agent | File |
|---|---|
| Codex | `AGENTS.md` |
| GitHub Copilot | `.github/copilot-instructions.md` |
| Claude Code | `CLAUDE.md` |

The installer generates generic project guidance with the supplied project name. It checks the selected destination files before showing the preview, requires an affirmative response, and opens final files in exclusive create-only mode. Existing selected files cause the full operation to stop without writes. `connect` retains its v1.0 syntax-only behavior.

## Security and limitations

The command does not create the project directory, install agent applications, read project source or host configuration, modify global/MCP settings, copy the AKE repository or knowledge files, or verify host discovery. On Windows it rejects UNC/device target paths. It rejects symbolic-link/junction directories in the project path or selected `.github` directory and does not overwrite an existing selected file.

The accepted Stage 1C limitations remain: pathname checks cannot guarantee race-safe handling of arbitrary shared paths or cross-account isolation. Exclusive file creation prevents replacing an already existing final file, but it does not make multi-file setup atomic or crash-safe. A later error can leave earlier created files; no automatic deletion or rollback occurs. This decision supersedes the earlier project-instruction write deferral only for this explicit setup flow and does not grant broader mutation authority.

## Evidence and follow-up

- Test the plan, selected-file mapping, existing-file conflict, confirmation, cancellation, and CLI flow.
- Keep user-facing docs aligned with generated paths and observed output.
- Revisit broader integration only with a separate owner-approved scope and operation-specific security evidence.
