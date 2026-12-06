# M16 - Dependency and Installation Audit

## Versions observed

- Node.js: `v24.21.0`
- npm: `11.19.0`
- Git: `2.55.0.windows.5`
- Repository manifest requirement: Node.js `>=20`, npm `>=9`

## Workspace structure

Root package workspaces:

- `knowledge-updater`
- `universal-installer`
- `project-bootstrap`
- `intelligence-engine`

The root lockfile uses lockfile version 3. The only root third-party package observed is `canonicalize@2.1.0`. Workspace manifests declare no third-party dependencies and no lifecycle scripts.

## Dirty-candidate installation

`npm install` in the dirty candidate completed:

- 10 packages audited.
- 0 vulnerabilities reported.
- 4 workspaces linked.
- No package hunting or per-module installation was needed.

The root package manifests are untracked in the dirty worktree, so this result proves only the dirty candidate.

## Lifecycle and network behavior

- No postinstall, preinstall, prepare, or prepublish script was declared.
- No AI model download was invoked.
- Ollama was only inspected through the existing status command.
- External applications and model weights are not installed by npm.

*** Add File: C:\AI-SELF-PROGRESS\AI-SKILLS-PUBLIC-CANDIDATE\M16-CLEAN-CLONE-VALIDATION.md
# M16 - Clean Clone Validation

## Exact revision

Both the remote `main` and local HEAD are:

`4aabad73d690ba00c807f85aa42c94c84e1d4696`

The revision was cloned successfully into an isolated temporary session directory.

## Clean-clone baseline

The clone started without:

- `node_modules`
- `.ai-skills-brain`
- `.knowledge-updater`
- local credentials or runtime indexes

## Failed clean-clone install

Exact command:

```powershell
npm install
```

Observed result:

- Exit code `-4058`
- `ENOENT`
- Could not read `package.json`

## Revision distinction

| Source | Result |
|---|---|
| Current remote `main` | Accessible; exact clone succeeds; no root package.json |
| Current local committed HEAD | Same SHA as remote; no root package.json |
| Dirty candidate worktree | Package manifests and candidate reports exist; npm install and tests run |
| Future release candidate | Not created; requires an approved commit/push |

A copy of the dirty worktree was not represented as a clean clone.

*** Add File: C:\AI-SELF-PROGRESS\AI-SKILLS-PUBLIC-CANDIDATE\M16-DEVELOPER-ONBOARDING.md
# M16 - Developer Onboarding

## npm-managed

- Node.js 20+ dependencies from the repository root.
- npm 9+ lockfile and workspace links.
- Repository CLIs and tests.

## Required external tools

- Git.
- Supported Node.js and npm.
- A shell; Windows 11 evidence was collected with PowerShell and Git.

## Optional integrations

| Integration | Observed state |
|---|---|
| Visual Studio Code | `1.149.0` present |
| GitHub Copilot | No Copilot extension/build identified; live discovery/invocation NOT VERIFIED |
| Agent Mode | Not verified |
| Codex | Codex executable not found on PATH; live compatibility NOT VERIFIED |
| Claude | Claude executable not found on PATH; live compatibility NOT VERIFIED |
| Ollama | Ollama executable and loopback API observed; version `0.40.21`; integration remains explicitly limited |
| Ollama model weights | Two local models were observed; npm does not download them |
| MCP | `.mcp.json` exists; host discovery remains unverified |

## Dirty-candidate smoke tests

- `npm run search -- "responsive overflow evidence"` returned source-backed results.
- `npm run brain -- status` ran successfully.
- `npm run ollama -- status` reached loopback Ollama API.
- `npm run bootstrap -- --help` returned usage.

These checks do not prove live Copilot, Codex, Claude, or clean-clone reproducibility.

