# Owner Approval — Interactive Project Setup Wizard

- **Status:** Approved
- **Approver:** Repository owner (user)
- **Approval date:** 2026-12-09 (Asia/Manila)
- **Scope:** AKE Universal Installer v1.1.0 `install` command only
- **Evidence:** In this conversation, the owner confirmed the desired installation flow: ask for a project name, select AI agents, preview project-local files, then create them after confirmation.

## Approved behavior

The wizard asks for a project name, an existing project directory, and one or more agents from Codex, GitHub Copilot, and Claude Code. It displays the exact selected instruction-file paths and contents and writes only after explicit confirmation. It creates only the selected project-local instruction files and refuses to overwrite existing selected files.

## Conditions and exclusions

- Keep `connect` syntax-only and separate from project setup.
- Do not write global/user configuration, MCP configuration, dependencies, or AKE knowledge files.
- Do not install AI agent applications or claim that generated instructions are discovered or followed by an agent.
- Keep project-specific files under the explicitly selected project directory.
- On Windows, limit writes to local drive-rooted paths; reject UNC and device paths.
- Document that the implementation does not establish race safety, cross-account isolation, atomic multi-file writes, or crash safety.
- Preserve files already created if a later operation fails; report partial results instead of deleting or rolling back project data.

This approval expands the v1.0 project-instruction creation deferral only for this separate, explicitly confirmed setup command. It does not approve broader filesystem mutation or reverse the accepted Stage 1C security findings.
