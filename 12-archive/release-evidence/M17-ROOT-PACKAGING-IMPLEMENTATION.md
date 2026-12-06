# M17 - Root Packaging Implementation

## Status

Implemented in the dirty candidate worktree. It is not present at the current committed `main` revision and has not been committed.

## Root architecture

- One root `package.json` and one root lockfile, lockfile version 3.
- Five workspaces: `knowledge-updater`, `universal-installer`, `project-bootstrap`, `intelligence-engine`, and `skill-engine`.
- The `skill-engine` package was added as a workspace so its test and syntax-check suites participate in root commands. `skill-library/` is content, not an npm package.
- The Knowledge Brain remains part of the Universal Installer; no duplicate workspace was added.
- Four workspaces use Node.js built-ins only. `skill-engine` declares `canonicalize` for RFC 8785 canonical JSON used in trust/signature verification.
- The pre-existing root-level `canonicalize` dependency was moved into the workspace that imports it; no other external runtime dependency is declared.

## Root commands

| Script | Effect |
|---|---|
| `npm test` | Run all five workspace test suites, including the Universal Skills Engine |
| `npm run check` | Run workspace syntax checks |
| `npm run validate` | Validate knowledge/skill metadata, links, workspace checks, and release integrity |
| `npm run integrity` | Regenerate candidate distribution and release-integrity inventories |
| `npm run integrity -- --check` | Verify inventory hashes and sizes without rewriting |
| `npm install` | Install/link the root workspaces |
| `npm ci` | Recreate workspace links from the root lockfile |

Supported versions are Node.js `>=20` and npm `>=9`. No workspace declares install or other lifecycle hooks. npm does not install VS Code, Copilot, Ollama, model weights, or other external applications.

## Implementation evidence

- Root, workspace, and lockfile workspace lists were compared and match.
- Lockfile regeneration used `npm install --package-lock-only --ignore-scripts --offline --no-audit`.
- The generated lock contains one required external package entry, scoped to `skill-engine`.
- Root `npm test` passed 298 tests with 11 Windows-specific skips and zero failures; root `npm run check` passed. The isolated test run initially exposed the dependency-scope error, which was corrected by declaring the dependency in `skill-engine`; final snapshot results are recorded in [M17-REPRODUCIBILITY-VALIDATION.md](./M17-REPRODUCIBILITY-VALIDATION.md).
- Isolated installation and full snapshot validation are recorded in [M17-REPRODUCIBILITY-VALIDATION.md](./M17-REPRODUCIBILITY-VALIDATION.md).

## Limitation

This packaging implementation remains uncommitted. A real clone of the current remote `main` still lacks the root manifest; the candidate is not clean-clone verified or release-ready.
