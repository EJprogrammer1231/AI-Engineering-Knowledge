# M17 - Dependency and Lockfile Report

## Root manifest

- Node.js engine: `>=20`
- npm engine: `>=9`
- Lockfile: one root `package-lock.json`, lockfile version 3
- Workspaces: Knowledge Updater, Universal Installer, Project Bootstrap, Intelligence Engine, Universal Skills Engine
- Root runtime dependency declarations: none
- Workspace runtime dependency declarations: `canonicalize@^2.1.0` in `skill-engine`
- External lockfile package entries: one
- Workspace install lifecycle hooks: none

`canonicalize@2.1.0` was present as a root dependency in the pre-M17 candidate. The isolated snapshot showed that Universal Skills Engine trust/signature code and its tests import it for RFC 8785 canonical JSON. The dependency is therefore declared by `skill-engine`, its owning workspace, rather than at the root. The other workspaces use Node.js built-ins.

## Reproducibility model

`npm install` links the root workspaces using the root manifest and lockfile. `npm ci` recreates the install from the same root lockfile. There are no package-local lockfiles and no package-by-package installation instructions.

The lockfile was regenerated offline with:

```powershell
npm install --package-lock-only --ignore-scripts --offline --no-audit
```

No package lifecycle scripts are declared. npm does not download software, AI models, embeddings, VS Code, Copilot, or Ollama for this project. Ollama/model use is optional and separately installed by the developer.

## Validation evidence

Root package and lock workspace lists match. The lockfile contains the same five workspace manifests and one pinned external dependency with a registry integrity hash. Isolated `npm install` and `npm ci` results are recorded in [M17-REPRODUCIBILITY-VALIDATION.md](./M17-REPRODUCIBILITY-VALIDATION.md).
