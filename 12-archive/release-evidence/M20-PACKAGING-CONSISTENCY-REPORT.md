# M20 Packaging Consistency Report

## Current candidate checks

| Check | Observed result |
|---|---|
| Root package manifest | package.json exists in the candidate worktree; Node requirement >=20; npm requirement >=9. |
| Root lockfile | package-lock.json exists, lockfileVersion 3; one root lockfile. |
| Workspaces | 5; all package name, version, dependency, devDependency, optionalDependency, and engine declarations match their lock entries. |
| Required scripts | test, check, validate, integrity are present at root. |
| Lifecycle scripts | None declared across root and the five workspaces for preinstall/install/postinstall/prepare. |
| Root external runtime dependencies | None. |
| canonicalize dependency | skill-engine declares ^2.1.0; lock resolves 2.1.0 with integrity metadata and Apache-2.0 license. |
| Dependency license notice | Installed node_modules/canonicalize/LICENSE contains Apache License 2.0 text; root LICENSE exists. |

## Workspace lock entries

| Workspace path | Package name | Version | Result |
|---|---|---|---|
| knowledge-updater | ai-skills-knowledge-updater | 1.0.0 | MATCH |
| universal-installer | ai-skills-universal-installer | 0.1.0 | MATCH |
| project-bootstrap | ai-skills-project-bootstrap | 0.1.0 | MATCH |
| intelligence-engine | ai-skills-intelligence-engine | 0.1.0 | MATCH |
| skill-engine | ai-skills-skill-engine | 0.1.0 | MATCH |

## Root commands

| Command | Script |
|---|---|
| npm run test | npm run test --workspaces --if-present |
| npm run check | npm run check --workspaces --if-present |
| npm run validate | node scripts/validate-knowledge.mjs && node scripts/validate-agent-skill-discovery.mjs && npm run check && node scripts/generate-release-integrity.mjs --check |
| npm run integrity | node scripts/generate-release-integrity.mjs |

## Reused M19 evidence and revision boundary

- M19 isolated 242-path candidate snapshot passed npm install and npm ci offline with lifecycle scripts disabled; M19 tests: 298 passed, 11 skipped, 0 failed; check, validate, and integrity passed. This is reused evidence, not a new M20 install/test run.
- M20 changed documentation and the internal distribution-classification mapping only; no package dependency or runtime implementation changed.
- Current branch/HEAD: main / 4aabad73d690ba00c807f85aa42c94c84e1d4696; origin/main points to the same old commit. The committed revision still lacks the candidate root package; no clean Git clone of the uncommitted candidate is claimed.
- Node/npm observed in this worktree: v24.21.0 / 11.19.0.

An initial ad-hoc check assumed workspace symlink entries must appear under node_modules/<workspace>; that assumption did not match this lockfile representation. The corrected check verified direct workspace path entries and passed; no package mismatch was found.
