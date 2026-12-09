# Installation Flow

> Historical proposal, superseded for current setup. The supported user flow is in the repository [README](README.md): clone the engine once, run `npm ci`, then run `npm run project:start`. This document's global installer, project-local knowledge copy, registry, backup, and rollback steps are not implemented by that command.

## Global Installation

1. Verify Windows and supported PowerShell.
2. Verify Git and Node.js 20 or newer.
3. Obtain a pinned release or verified repository archive.
4. Verify the release integrity manifest and checksums.
5. Install into `%LOCALAPPDATA%\AI-SKILLS\`.
6. Register the global `ai-skills` command.
7. Update PATH safely, preserving existing entries.
8. Write the installation manifest and audit log.
9. Run `ai-skills --version`.
10. Detect agents and report configuration evidence separately from live verification.

The proposed bootstrap URL is not currently a verified release interface.

## Project Setup

1. `ai-skills setup` starts.
2. Ask for a project name unless automation supplies one.
3. If already inside an existing project, offer to connect the current directory.
4. For an empty directory, offer initialization or a location elsewhere.
5. Validate absolute paths and reject traversal, UNC, filesystem-root, and conflicting unsafe targets.
6. Install missing project-local knowledge only.
7. Preserve existing files and produce a per-file report.
8. Detect project language and frameworks.
9. Detect and plan supported agent adapters.
10. Obtain authorization for agent configuration changes.
11. Apply and verify integration separately.
12. Persist project and registry status.

## Repeat and Recovery

- Re-run setup to repair missing managed files.
- Never overwrite user-modified managed files without review.
- Back up authorized modifications before changing them.
- Roll back interrupted or failed transactions where a recoverable state exists.
- Remove only installer-owned files during disconnect or uninstall.
