# M19 Root Packaging Review

## Root install architecture

| Item | Observed state |
|---|---|
| Root package | `package.json`, name `ai-skills`, version `1.2.0`, private workspace |
| Node/npm requirements | Node.js `>=20`, npm `>=9` |
| Root lockfile | `package-lock.json`, lockfile version 3; one consistent root lockfile |
| Workspace count | 5: knowledge-updater, universal-installer, project-bootstrap, intelligence-engine, skill-engine |
| Package/workspace lock alignment | Root lockfile contains package/workspace entries and resolved dependency integrity metadata; isolated `npm install` and `npm ci` passed |
| External packages | `canonicalize@2.1.0` (Apache-2.0) |
| Root-declared runtime dependencies | none |
| Lifecycle hooks | none declared in root/workspace package manifests |
| Root scripts | `test`, `check`, `validate`, `integrity`, plus CLI shortcuts for MCP/search/brain/Ollama/bootstrap/setup |

`canonicalize@2.1.0` is declared in the `skill-engine` workspace because that importing package uses RFC 8785 canonical JSON. The other workspaces use Node.js built-ins and do not require external runtime dependencies. The lockfile identifies Apache-2.0 and registry integrity metadata; preserve the package's license notice. No per-module lockfiles or installation instructions are required.

## Verification

The exact public 242-path temporary snapshot passed offline `npm install`, offline `npm ci`, `npm test` (298 passed, 11 skipped, 0 failed), `npm run check`, `npm run validate`, and `npm run integrity -- --check`. `--ignore-scripts` prevented lifecycle execution and offline mode prevented network downloads. No external runtime, model, embedding, IDE, or host application was installed.

## Revision and integration limits

- Local branch/HEAD: `main` / `4aabad73d690ba00c807f85aa42c94c84e1d4696`; the local `origin/main` ref is `4aabad73d690ba00c807f85aa42c94c84e1d4696`.
- M17 verified the exact committed remote revision lacks a root package. M19 has not created a commit or performed a clean Git clone of the candidate.
- Root package readiness is proven for the isolated payload snapshot only; clean-clone success for the future committed revision is not yet established.
- Copilot integration requires separate live verification. Codex and Claude remain deferred until access is available. Production security remains **HOLD**.
