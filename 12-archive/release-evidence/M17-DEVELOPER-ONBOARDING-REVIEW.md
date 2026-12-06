# M17 - Developer Onboarding Review

## README coverage

The root README states:

- Supported Node.js `>=20` and npm `>=9`.
- Clone and root install commands, plus `npm ci` for a lockfile-enforced install.
- First-run test, check, validate, and integrity commands.
- Five root npm workspaces and the non-package `skill-library/` content.
- Required external prerequisites and optional integrations separately from npm-installed components.
- Copilot configuration prerequisites with live behavior explicitly unverified.
- Codex and Claude deferred until compatible host access is available.
- Ollama as optional, externally installed, with models already local; no automatic model download.
- Troubleshooting for the current committed revision’s missing `package.json`, MCP discovery, and platform-specific skips.

## Current limitation

The clone/install commands apply after an owner-authorized commit includes the root package files. The current remote `main` does not yet include them; README calls this out rather than promising a successful install against that revision.

## External prerequisites

- Git for clone operations.
- Node.js 20+ and npm 9+ for root workspaces.
- VS Code and a compatible GitHub Copilot extension/access for Copilot use; actual host discovery and invocation require separate live verification.
- Codex and Claude hosts are not available for verification and remain deferred.
- Ollama is optional; install separately if wanted and provide any desired model locally. npm does not install Ollama or models.

No claim of a live external integration is made by README or this review.
