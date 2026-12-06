# M22 Dependency and Installation Review

**Status:** PASS_WITH_LIMITATIONS

## Workspace manifests

All five workspace manifests declare `node >=20` through the applicable package. The root lockfile is lockfile v3 and records one external runtime package:

- `canonicalize@^2.1.0`
- Importing workspace: `skill-engine`
- Lockfile resolution: `canonicalize@2.1.0`

No undeclared runtime dependency was identified in the reviewed workspace manifests.

## Lifecycle behavior

No suspicious `preinstall`, `install`, `postinstall`, `preuninstall`, or `postuninstall` script is declared in the 116-path package manifests.

The only network-style implementation findings are:

- Loopback Ollama endpoint detection and local version probing.
- Loopback or example endpoints in tests and schemas.
- Schema references to the public JSON Schema namespace.

No package install, model download, package download, or lifecycle script was executed during M22.

## Installation risks

The Universal Installer and Project Bootstrap preserve review/confirmation boundaries for setup and synchronization. Project Bootstrap exposes an explicit Git initialization command. MCP writes require an environment-controlled opt-in. The Ollama status file may record a local executable path, endpoint, version, and model names, so targets should review that file before distribution.

## Verification

The following read-only checks passed:

- `node scripts/validate-knowledge.mjs`
- `node scripts/validate-agent-skill-discovery.mjs`
- `npm run check --workspaces --if-present`

`node scripts/generate-release-integrity.mjs --check` found `ROADMAP.md` mismatched. This is a release-integrity correction, not a dependency or installation failure.
