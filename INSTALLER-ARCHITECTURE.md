# Universal Installer Architecture

> Historical proposal, superseded for current setup. The supported shared-checkout workflow is documented in the repository [README](README.md) and implemented in `universal-installer/src/project-start.mjs`. The global runtime, project-local `AI-SKILLS/` copy, registry, and global configuration described below are not part of `npm run project:start`.

## Layer 1 - Global PC Installation

The PC-level install should own:

- one global runtime under `%LOCALAPPDATA%\AI-SKILLS`;
- `bin` command entry points;
- immutable release and knowledge storage;
- project registry;
- managed backups;
- audit and diagnostic logs;
- global configuration;
- update and repair operations.

The recommended layout is `bin/`, `runtime/`, `knowledge/current/`, `knowledge/releases/`, `registry/`, `backups/`, `logs/`, and `config/`.

## Layer 2 - Project-Local Installation

Each project owns a project-local `AI-SKILLS/` knowledge copy and `.ai-skills/` installation metadata:

- project instructions;
- project context;
- installation manifest;
- knowledge version;
- connection status;
- managed backup and conflict state.

Private project context must never be copied into reusable knowledge or another project.

## Layer 3 - Agent Connection

Adapters are provider-specific implementations behind a common contract:

```text
detect
inspectCapabilities
planIntegration
applyIntegration
verifyIntegration
disconnect
```

The core installer must preserve provider-neutral statuses: `DETECTED`, `CONFIGURED`, `CONNECTED`, `FUNCTIONALLY_VERIFIED`, `UNAVAILABLE`, `FAILED`, and `NEEDS_USER_ACTION`.

## Existing Reusable Components

- Universal Installer setup and connection: `universal-installer/src/setup.mjs`
- Agent discovery: `universal-installer/src/discover-agents.mjs`
- Command-level verification: `universal-installer/src/verify-agents.mjs`
- Guarded synchronization: `universal-installer/src/sync.mjs`
- Project detection and bootstrap: `project-bootstrap/`
- Knowledge search and evidence gates: `knowledge-updater/`

## Global-to-Project Flow

1. One-time bootstrap installs a verified runtime.
2. The global CLI selects or creates a project.
3. A project-local knowledge copy is created or repaired without overwriting existing files.
4. Project metadata and an isolated context summary are written.
5. Adapters detect and configure supported agents only after authorization.
6. Configuration and live knowledge access are verified separately.
7. Status is persisted to the project and global registry.
