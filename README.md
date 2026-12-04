# AI-SKILLS

AI-SKILLS is a practical, provider-agnostic engineering knowledge base for AI coding agents. It brings reusable skills, engineering workflows, project setup tools, and privacy-guarded knowledge updates into one repository—so teams can give agents consistent guidance without silently publishing private project data.

## Release status

This release is `v1.2.0`, extending the published baseline with guarded synchronization, live capability discovery, an intelligence lifecycle engine, and synthetic end-to-end workflow evidence.

## Easy Windows setup in a clean VS Code workspace

Open a PowerShell terminal in VS Code, then run all commands below.

### 1. Install prerequisites

- Install Git.
- Install Node.js 20 or newer.
- Open VS Code.
- Verify that prerequisites are available:

```powershell
git --version
node --version
```

No npm packages need to be installed for the setup command.

### 2. Clone AI-SKILLS

Choose a separate source folder outside the project you are creating:

```powershell
git clone https://github.com/EJprogrammer1231/AI-Engineering-Knowledge.git C:\AI-SKILLS
cd C:\AI-SKILLS
```

### 3. Create a project and its sibling knowledge folder

Replace `my-project` and `C:\workspace` with your own project name and folder:

```powershell
node C:\AI-SKILLS\universal-installer\src\cli.mjs setup `
  --workspace C:\workspace `
  --project-name my-project `
  --knowledge-source C:\AI-SKILLS `
  --confirm
```

This creates:

```text
C:\workspace\my-project\
C:\workspace\my-project\AI-SKILLS\
```

The project and its own reusable knowledge copy are placed under `C:\workspace\my-project\`.

Existing project files and existing knowledge files are preserved. The installer does not overwrite them.

Open the new project in VS Code:

```powershell
code C:\workspace\my-project
```

In VS Code, start with `AGENTS.md` in the project and the copied knowledge folder beside the project.

### 4. Connect another existing project

For a project that already exists:

```powershell
node C:\AI-SKILLS\universal-installer\src\cli.mjs connect `
  --target C:\workspace\another-project `
  --knowledge-source C:\AI-SKILLS `
  --confirm
```

This creates or updates only the sibling `C:\workspace\another-project\AI-SKILLS\` copy and preserves existing files.

### 5. Check detected coding agents

```powershell
node C:\AI-SKILLS\universal-installer\src\cli.mjs discover
node C:\AI-SKILLS\universal-installer\src\cli.mjs verify
```

Discovery and verification report evidence found on this machine. The presence of configuration or a command does not guarantee that live agent integration works.

## Installer safety and limitations

- Setup requires explicit `--confirm`.
- Knowledge synchronization requires explicit `--authorize`.
- Secrets, personal data, customer-specific rules, and excluded materials are not eligible for synchronization.
- Existing files are preserved.
- Codex and Claude live command integration can only be reported if their commands are available.
- GitHub Copilot integration requires an operational Copilot CLI or VS Code host; file presence alone is not proof of integration.
- For guarded synchronization commands and full options, see [`universal-installer/README.md`](universal-installer/README.md).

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
