# Agent Knowledge Engine

**Engineering Knowledge. Intelligent Agents. Universal Integration.**

A provider-agnostic engineering knowledge platform for AI coding agents. It brings reusable skills, evidence-based knowledge updates, project bootstrapping, governance, and integration guidance together in one repository.

## What you can do

- **Find engineering guidance** in a searchable, organized Markdown knowledge base.
- **Reuse focused Agent Skills** for documentation, web design, and knowledge workflows.
- **Bootstrap project guidance** with a review-first tool that avoids overwriting existing files.
- **Create project-local knowledge copies** with an installer that respects the distribution and privacy rules.
- **Explore provider-neutral knowledge lifecycle tooling.** The Intelligence Engine is experimental; it does not publish changes autonomously.

## Get started

### Requirements

- Node.js 20 or newer
- npm 9 or newer
- Git to clone the repository

### Install

Run these commands from a terminal:

```text
git clone https://github.com/EJprogrammer1231/agent-knowledge-engine.git
cd agent-knowledge-engine
npm ci
```

`npm ci` installs the five workspace packages from the committed lockfile. You do not need to install packages separately.

### Try a search

```text
npm run search -- "JavaScript async error handling"
npm run brain -- status
```

The knowledge search finds relevant repository guidance. The brain status command is a read-only check for the optional local retrieval index. Local indexes and caches are stored in Git-ignored folders; they are not added to shared knowledge.

To check your installation:

```text
npm test
npm run validate
```

## Use the included skills

The repository includes two general skills under `.agents/skills/`: `agent-skill-builder` and `knowledge-updater`.

Six additional skills are approved for GitHub Copilot and Codex-compatible agents:

- Project evidence documentation
- Web color systems
- Web content clarity
- Web responsive design
- Web typography
- Verified engineering workflow

Codex-compatible agents use the canonical skill folders in `.agents/skills/`. GitHub Copilot's documented project skill location is `.github/skills/`; complete copies of the six approved skills are provided there. Validation checks that every Copilot copy has the same files and contents as its canonical source.

Open this repository as your agent's workspace, then check its skills list or invoke the skill relevant to your task. Host behavior depends on the specific product and version. **Live discovery and invocation have not been verified in this repository's current environment.**

See the [skill index](09-shared-knowledge/skill-index.md), [approval and provenance record](06-audit/APPROVED-AGENT-SKILLS-20261206.json), and [VS Code Agent Skills documentation](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference).

## Packages

| Package | What it provides |
|---|---|
| [Knowledge Updater](knowledge-updater/README.md) | Local search and evidence-gated knowledge updates |
| [Universal Installer](universal-installer/README.md) | Project-local knowledge copies, setup, and retrieval tools |
| [Project Bootstrap](project-bootstrap/README.md) | Review-first project guidance files |
| [Intelligence Engine](intelligence-engine/README.md) | Experimental lifecycle and knowledge-prioritization library |
| [Universal Skills Engine](skill-engine/README.md) | Local skill lifecycle and governance tooling; production trust is disabled |

`skill-library/` contains skill content, not a separate npm package. Experimental real-agent evaluation work is not included in the product workspaces.

## Set up a project

The installer can create a project and a local knowledge copy. This command makes changes only after you include `--confirm`; replace the example paths with your own:

```powershell
npm run setup:project -- --workspace "C:\work" --project-name demo --knowledge-source "C:\path\to\agent-knowledge-engine" --confirm
```

Review the target and output before using the command. Existing project files are preserved. For other workflows and limitations, see the [Universal Installer guide](universal-installer/README.md).

## Develop and verify

Run these from the repository root:

| Command | Purpose |
|---|---|
| `npm test` | Run the workspace test suites |
| `npm run check` | Run workspace syntax checks |
| `npm run validate` | Check knowledge links, Agent Skill metadata, skill mirrors, workspace checks, and integrity data |
| `npm run search -- "<query>"` | Search the shared Markdown knowledge |
| `npm run mcp` | Start the local stdio MCP server |

The default MCP configuration exposes read-oriented tools. Capturing or rolling back knowledge is a separate, explicit local operation.

## Support and release status

This repository includes instructions and packaging for GitHub Copilot and Codex-compatible agents. The six skills above are approved for both. Other integrations are documentation or adapter work, not a guarantee of live support. Confirm the supported skill locations and behavior with your host and version.

The latest published release is `v1.2.2`. Changes on `main` after that tag are not part of a published release unless they are separately tagged and published.

## Privacy and governance

- Do not add credentials, private project rules, customer data, personal information, or private chat transcripts to shared guidance.
- Review generated project files and any local state before committing or sharing them.
- Read [Privacy and Data Handling](docs/PRIVACY.md), [Provenance and Rights](docs/PROVENANCE.md), and [Contribution guidance](CONTRIBUTING.md) before contributing.
- This repository uses the MIT License. Its presence does not independently establish rights to third-party material.
