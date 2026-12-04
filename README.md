# AI-SKILLS

AI-SKILLS is a portable engineering knowledge base for coding agents. It includes reusable engineering guidance, workflows, templates, local tools, and Agent Skills.

## Release status

This release is `v1.2.0`, extending the published baseline with guarded synchronization, live capability discovery, an intelligence lifecycle engine, and synthetic end-to-end workflow evidence.

## Contents

- Core, general, specialized, and technology-specific engineering guidance.
- Workflows, review procedures, evaluations, and templates.
- Two approved Agent Skills: `agent-skill-builder` and `knowledge-updater`.
- Five candidate Agent Skills: `project-evidence-documentation`, `web-color-system`, `web-content-clarity`, `web-responsive-design`, and `web-typography`.
- Knowledge Updater, a local Markdown search and evidence-gated update tool with CLI and stdio MCP interfaces.
- Project Bootstrap, a local tool for planning and creating a small set of project guidance files.

The five candidate skills are located under `.agents/skills/` and compatible hosts may discover them. Their discoverability does not mean they are approved. Use the approval status in `MANIFEST.json` and `09-shared-knowledge/skill-index.md`; do not treat candidate skills as approved baseline guidance.

## Requirements and use

- Node.js 20 or newer.
- No package installation is required; the included tools use Node.js built-ins.
- Git is required only for Project Bootstrap's separately confirmed `init-git` command and related integration tests.

Open this repository in a compatible coding agent. Start with [`AGENTS.md`](AGENTS.md), [`MASTER-PROMPT.md`](MASTER-PROMPT.md), and the relevant entries in [`09-shared-knowledge/skill-index.md`](09-shared-knowledge/skill-index.md). Codex and GitHub Copilot guidance is included under `04-agent-adapters/`; other agents are covered by an integration contract. File presence and `.mcp.json` do not guarantee host discovery.

Knowledge Updater commands, from `knowledge-updater/`:

```text
npm test
npm run validate
```

Project Bootstrap commands, from `project-bootstrap/`:

```text
npm test
npm run check
```

The root knowledge validator can be run with:

```text
node scripts/validate-knowledge.mjs
```

Project Bootstrap's dedicated `init-git.test.mjs` is withheld while the provenance of one mock Git diagnostic is unresolved. The included CLI and end-to-end suites still exercise confirmation, target boundaries, and initialization in temporary targets; they do not replace the withheld test's full coverage. `init-git` remains an explicit, separately confirmed operation.

## Policies and documentation

- [Contribution guidance](CONTRIBUTING.md)
- [Privacy and Data Handling](docs/PRIVACY.md)
- [Provenance and Rights](docs/PROVENANCE.md)
- [Changelog](08-governance/changelog.md)
- [Release integrity manifest](RELEASE-INTEGRITY-MANIFEST.json)

Public issue forms are visible publicly; do not use them for sensitive security details, credentials, personal data, or confidential project information.

## License

This repository includes the MIT License in [`LICENSE`](LICENSE). See [`docs/PROVENANCE.md`](docs/PROVENANCE.md) for provenance limitations and owner-rights statements.
