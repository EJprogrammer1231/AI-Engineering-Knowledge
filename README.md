# AI-SKILLS

AI-SKILLS is a provider-agnostic engineering knowledge base and set of local developer tools for AI coding agents. It provides canonical engineering guidance, approved Agent Skills, project setup utilities, evidence-gated knowledge maintenance, and retrieval with source validation.

## Distribution status

`v1.2.1` is published. The exact released tag commit is
`30c37a94b1f76f5f0240442cd32c02032a526473` (`v1.2.1`, tag object
`ead65afb8dec5b44000e4f4036b4bdab5a9dc76d`). The existing `v1.2.0`
release remains unchanged and published.

Current `main` is at `83bc5d30f0be21ad7356bc35881920695f7060c0` and
contains post-release changes after `30c37a94b1f76f5f0240442cd32c02032a526473`.
The seven-file post-release delta includes cross-platform integrity and
Universal Installer changes. It is not part of the published `v1.2.1`
release.

The five additional Agent Skills retain `OWNER_APPROVAL_RESOLVED` status
and are approved only for Codex-compatible Agent Skill discovery. They are
not approved for GitHub Copilot discovery or as universally supported
baseline skills. See the [Codex-only approval record](06-audit/APPROVED-CODEX-SKILLS-20261206.json),
[distribution manifest](06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json),
and [fresh-copy validation report](06-audit/AI-SKILLS-DISTRIBUTION-VALIDATION-20261205.md).

**Installation status:** the released tag commit and current `main` both
contain the root `package.json` and `package-lock.json`. This worktree may
contain additional post-release changes, so do not treat worktree tests or
candidate-worktree results as clean-clone evidence for `v1.2.1`.

Live GitHub Copilot or Codex discovery and invocation remain unverified.
The repository configuration and integration guidance are not evidence of
live host discovery or behavior.

## Requirements

- Node.js 20 or newer.
- npm 9 or newer for the committed workspace lockfile.
- Git only for cloning and Project Bootstrap's separately confirmed `init-git` operation.
- A compatible AI coding agent is optional for using the Markdown knowledge and local CLIs.
- Ollama is optional and is never installed or configured automatically.

Four of the five workspaces use Node.js built-ins only. The Universal Skills Engine declares `canonicalize` for RFC 8785 canonical JSON used in trust/signature verification; no other external runtime dependency is declared. The three unfinished real-agent evaluation arms are not npm workspaces or product functionality.

## Install

After an owner-authorized release commit includes the root package files, clone the repository, enter its root, and install once:

```powershell
git clone https://github.com/EJprogrammer1231/AI-Engineering-Knowledge.git
Set-Location AI-Engineering-Knowledge
npm install
```

For a reproducible install from the committed lockfile, use `npm ci` instead. Both commands link the five root workspaces; no package-local install is needed. The lockfile includes the single required `canonicalize` dependency for the Universal Skills Engine. No dependency lifecycle scripts are declared. Review future dependency and lifecycle changes before upgrading the lockfile.

## Quick start

From the repository root:

```text
npm test
npm run validate
npm run brain -- status
npm run search -- "JavaScript async error handling"
npm run brain -- search "API input validation and authorization"
```

`npm run brain -- status` is the read-only first-run check; it reports whether a local index exists without creating one. Run `search` or `index` explicitly when needed.

Project setup is an explicit, confirmed operation. For example, in PowerShell:

```powershell
npm run setup:project -- --workspace 'C:\work' --project-name demo `
  --knowledge-source (Get-Location).Path --confirm
```

Review the target and resulting files. The installer preserves existing files and uses the reviewed distribution manifest to exclude private/runtime files and unapproved items from project copies. It does not copy `APPROVED_CODEX_COMPATIBLE_AGENTS_ONLY` skills into project-local knowledge copies.

## Included packages

| Package | Purpose | Documentation |
|---|---|---|
| Knowledge Updater | Search canonical Markdown, provide local MCP retrieval, and validate evidence-gated updates | [knowledge-updater/README.md](knowledge-updater/README.md) |
| Universal Installer | Create project-local knowledge copies, discover agent commands, run local brain retrieval, and support guarded synchronization | [universal-installer/README.md](universal-installer/README.md) |
| Project Bootstrap | Review-first creation and validation of a small set of project guidance files | [project-bootstrap/README.md](project-bootstrap/README.md) |
| Intelligence Engine | Experimental provider-agnostic library for knowledge proposal lifecycle and gap prioritization | [intelligence-engine/README.md](intelligence-engine/README.md) |
| Universal Skills Engine | Local skill lifecycle, governance, trust, and package tooling; production trust remains disabled | [skill-engine/README.md](skill-engine/README.md) |

The Intelligence Engine is a library, not an autonomous knowledge publisher. `skill-library/` contains skill content rather than an npm package. The real-agent delivery experiments under `07-evaluation/real-agent-knowledge-delivery/` contain TODO implementations and failing tests; they are excluded from product workspaces and are not represented as working features.

## Root commands

| Command | Action |
|---|---|
| `npm install` or `npm run setup` | Install/link all workspaces from the root |
| `npm ci` | Reproducibly install/link workspaces from the root lockfile |
| `npm test` | Run every product workspace test suite |
| `npm run check` | Run syntax checks in each product workspace |
| `npm run validate` | Validate repository links/skill metadata and run workspace checks |
| `npm run search -- "<query>"` | Search canonical knowledge |
| `npm run brain -- status` | Read-only first-run check; does not create an index |
| `npm run brain -- search "<task>"` | Run local lexical/graph retrieval; see installer docs for other brain commands |
| `npm run ollama -- status` | Check an already installed local Ollama service |
| `npm run bootstrap -- plan --target "<absolute-path>"` | Plan project guidance changes |
| `npm run setup:project -- <options>` | Run the explicit Universal Installer setup flow |
| `npm run mcp` | Start the local stdio MCP server |
| `npm run integrity` | Regenerate candidate distribution and release-integrity inventories |
| `npm run integrity -- --check` | Verify current inventory hashes and sizes without rewriting them |

`npm run integrity` updates the local manifest and integrity inventory; review those changes before accepting them. It is not a signature, approval, or publication step.

## Agent support

The repository includes adapter guidance for VS Code GitHub Copilot and Codex, templates for selected agents, and a general integration contract for other hosts. Copilot use requires a compatible VS Code installation, GitHub Copilot extension/access, and a host that supports the configured MCP flow; live discovery and invocation are not verified for this candidate. Codex and Claude are documented but deferred until compatible host access is available. These are configuration and guidance surfaces, not proof of live discovery or behavior. Verify the exact host and version you use.

Two Agent Skills are approved baseline guidance: `agent-skill-builder` and `knowledge-updater`. Five additional skills have owner approval for Codex-compatible hosts only: `project-evidence-documentation`, `web-color-system`, `web-content-clarity`, `web-responsive-design`, and `web-typography`. Their repository discovery path is `.agents/skills/`, matching Codex repository-scope conventions. The documented GitHub Copilot project skill path is `.github/skills/`; this repository does not place or copy the five approved skills there. This repository-level boundary is enforced by validation and installer classification, but live host discovery remains unverified until tested in an actual Codex-compatible environment. See [the approval record](06-audit/APPROVED-CODEX-SKILLS-20261206.json), `MANIFEST.json`, and `09-shared-knowledge/skill-index.md`.

## MCP configuration

The workspace-root `.mcp.json` uses relative paths and exposes the read-oriented `search_knowledge`, `brain_search`, and `brain_status` tools by default. Open this repository root in VS Code Copilot or another compatible host and verify server discovery there; `.mcp.json` presence alone is not verification. The MCP server itself also disables capture and rollback tools by default. No user-level or global agent configuration is changed.

MCP startup may create local index/state under `.knowledge-updater/` and `.ai-skills-brain/`; these paths are ignored by Git and excluded from the public integrity inventory. Capturing or rolling back canonical knowledge remains an explicit local CLI operation and must follow the documented evidence and approval process.

## Optional Ollama

Ollama is optional. Install it separately using its official instructions if you want local embedding or summarization support, then check it without changing global configuration:

```text
npm run ollama -- status
npm run ollama -- models
npm run brain -- status
```

Models must already be available locally before indexing with embeddings or summaries. AI-SKILLS does not download models. Without Ollama, lexical and graph retrieval remain available. Installer setup can write `.ai-skills/ollama-status.json` in the target project; it may include the local executable path, endpoint, version, and model names. Review or remove that file before sharing the project. See [Universal Installer documentation](universal-installer/README.md).

## Security and privacy

- Keep credentials, private project rules, customer data, personal data, chat transcripts, and sensitive logs out of shared guidance and test fixtures.
- Repository tools operate locally by default. MCP hosts may retain tool inputs or logs under their own policies.
- Setup, synchronization, project writes, and Git initialization require explicit confirmation/authorization.
- Review detected paths and project-local Ollama status before committing target-project files.
- The default MCP configuration is read-oriented; write-enabled MCP operations are opt-in and not configured here.
- See [Privacy and Data Handling](docs/PRIVACY.md), [Provenance and Rights](docs/PROVENANCE.md), and [Contribution guidance](CONTRIBUTING.md).

## Troubleshooting

- **Workspace install fails:** verify Node.js 20+, npm 9+, and run `npm install` from the repository root.
- **`npm install` reports a missing root `package.json`:** verify that you cloned the intended release revision; older repository revisions may predate the root workspace. Do not install modules one-by-one.
- **A package command is unavailable:** confirm root installation completed and use the root scripts shown above rather than installing inside a package.
- **MCP tools are missing:** open the repository root as the workspace, confirm workspace trust, inspect the host's MCP server status, and start a fresh agent session. Do not infer discovery from the config file.
- **Brain search has no embeddings:** check `npm run ollama -- status`; lexical/graph retrieval works without Ollama.
- **Project Bootstrap skips or blocks an operation:** read its plan, warning, and exit code before applying; see its README for path and platform limitations.
- **Windows tests skip filesystem permission/symlink cases:** report the skips; they are not passing coverage.

## Governance and release integrity

- [Contribution guidance](CONTRIBUTING.md)
- [Changelog](08-governance/changelog.md)
- [Release metadata](MANIFEST.json)
- [Release integrity inventory](RELEASE-INTEGRITY-MANIFEST.json)
- [Provenance and rights](docs/PROVENANCE.md)

After changing a reviewed file classification, `npm run integrity` regenerates both file-level inventories. Review the classification scope first; `npm run integrity -- --check` is read-only and verifies the selected hashes and counts.

The MIT license is in [LICENSE](LICENSE). Its presence does not independently establish rights to third-party material. Public issue forms must not be used for credentials, personal data, or confidential security reports.

## Milestone 15

M15 reports are available at [M15-END-TO-END-ACCEPTANCE-REPORT.md](M15-END-TO-END-ACCEPTANCE-REPORT.md), [M15-ENVIRONMENT-CAPABILITY-AUDIT.md](M15-ENVIRONMENT-CAPABILITY-AUDIT.md), [M15-COPILOT-DISCOVERY-EVIDENCE.md](M15-COPILOT-DISCOVERY-EVIDENCE.md), [M15-COPILOT-INVOCATION-RESULTS.md](M15-COPILOT-INVOCATION-RESULTS.md), [M15-REAL-DEVELOPMENT-WORKFLOW.md](M15-REAL-DEVELOPMENT-WORKFLOW.md), [M15-SKILL-PROPOSAL-VALIDATION.md](M15-SKILL-PROPOSAL-VALIDATION.md), [M15-UPDATE-WORKFLOW-VALIDATION.md](M15-UPDATE-WORKFLOW-VALIDATION.md), [M15-PROJECT-ISOLATION-VALIDATION.md](M15-PROJECT-ISOLATION-VALIDATION.md), and [M15-IMPLEMENTATION-GAPS.md](M15-IMPLEMENTATION-GAPS.md).

M15 adds controlled lifecycle tests but does not upgrade live GitHub Copilot discovery or invocation beyond the observed environment state.

## Historical Release Reviews

M16-M19 milestone reports are retained as internal audit evidence and are not part of the public distribution. Use this README, the root package manifests, and the release integrity inventory for current installation and distribution guidance.
