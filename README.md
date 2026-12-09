# Agent Knowledge Engine

**Engineering Knowledge. Intelligent Agents. Universal Integration.**

Agent Knowledge Engine is a provider-agnostic collection of reusable engineering guidance and local tools for AI coding-agent workflows. The repository combines a Markdown knowledge base, Agent Skills, evidence-gated knowledge updates, project setup, local retrieval, and governance utilities.

## Requirements and installation

- Node.js 20 or newer
- npm 9 or newer
- Git to clone the repository

```sh
git clone https://github.com/EJprogrammer1231/agent-knowledge-engine.git
cd agent-knowledge-engine
npm ci
```

The root npm workspace installs the five packages from the lockfile. No separate package installation is needed.

## Quick start

Search the canonical Markdown knowledge:

```sh
npm run search -- "JavaScript async error handling"
```

Check the optional local engineering brain without creating an index:

```sh
npm run brain -- status
npm run brain -- doctor
```

For the full local retrieval workflow, first install Ollama separately and make sure the desired models are already available. These commands do not download models:

```sh
npm run ollama -- status
npm run ollama -- models
npm run ollama -- doctor
npm run brain -- index --embedding-model nomic-embed-text:latest --ollama-model qwen3:4b
npm run brain -- search "authentication security testing" --limit 3
npm run brain -- inspect
npm run brain -- benchmark "authentication security testing"
```

Brain indexing and rebuilding write generated local data under `.ai-skills-brain/`. Brain search can refresh an existing stale index. Status, doctor, inspect, and benchmark are read-oriented. Ollama is contacted at the loopback default `http://127.0.0.1:11434`; non-loopback HTTP and redirects are rejected. The CLI does not install Ollama, download models, or change global Ollama settings. Generated summaries are unverified aids and are returned with canonical source paths and hashes.

## Repository skills

Two general repository skills are available under `.agents/skills/`: `agent-skill-builder` and `knowledge-updater`.

Eight additional skills are owner-approved for Codex-compatible agents and GitHub Copilot:

- Project evidence documentation
- Web color systems
- Web content clarity
- Web responsive design
- Web typography
- Verified engineering workflow
- Read-only change review
- Codebase Map architecture review

Codex-compatible tools use canonical `.agents/skills/` folders. GitHub Copilot mirrors are in `.github/skills/`; repository validation checks that all eight mirrors match their canonical source files. The [approval records](06-audit/) and [skill index](09-shared-knowledge/skill-index.md) describe their scope. Live host discovery and invocation have not been verified in this environment. Claude and other hosts are documented or adapter-level only; repository files do not prove host compatibility.

## Packages

| Package | Purpose |
|---|---|
| [Knowledge Updater](knowledge-updater/README.md) | Search Markdown guidance and apply evidence-gated local knowledge updates. |
| [Universal Installer](universal-installer/README.md) | Create project-local knowledge copies, discover tools, operate local retrieval, and run explicitly authorized synchronization workflows. |
| [Project Bootstrap](project-bootstrap/README.md) | Plan and apply reviewable README, AGENTS.md, and `.gitignore` files without replacing existing files. |
| [Intelligence Engine](intelligence-engine/README.md) | Experimental provider-neutral knowledge lifecycle and prioritization library; no autonomous publishing. |
| [Universal Skills Engine](skill-engine/README.md) | Local skill inventory, validation, packaging, governance, and trust tooling. Production trust remains disabled. |

`skill-library/` contains skill material, not a separate npm workspace. Experimental real-agent evaluation work is not part of these product packages.

## AKE Universal Installer v1

AKE Universal Installer is a separately versioned, dependency-free CLI in this repository; it is not one of the five root npm workspaces. Version 1.0.0 provides syntax-only project selection. It does not clone a checkout, inspect project or host files, install packages, modify configuration, start a server, or claim a functional host connection.

It requires Node.js 22 or newer and has no runtime dependencies.

### Set up from a fresh clone

```sh
git clone https://github.com/EJprogrammer1231/agent-knowledge-engine.git
cd agent-knowledge-engine
node --version
```

Use Node.js 22 or newer. No `npm install` or `npm ci` is needed to run AKE Universal Installer; it uses only Node.js built-ins. The package is available in the full clone or the [v1.0.0 release archive](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/ake-universal-installer-v1.0.0).

### Run it

From the repository root, select the source checkout and optionally a target project:

```sh
node ake-universal-installer/src/cli.mjs connect --source /absolute/path/to/agent-knowledge-engine --target /absolute/path/to/project
```

`--target` is optional. Connect validates absolute path syntax only and reports `CONNECT_SELECTED`; it does not verify that either path exists. Dependency preflight currently returns `PREFLIGHT_INCOMPLETE` with `DEPENDENCIES_UNKNOWN`, and host preview returns `HOST_CONFIG_UNSUPPORTED`, because their independent read boundaries and required evidence are not defined. See the [AKE Universal Installer guide](https://github.com/EJprogrammer1231/agent-knowledge-engine/blob/ake-universal-installer-v1.0.0/ake-universal-installer/README.md) for output, security limits, troubleshooting, and tests.

### Run the tests

From the repository root:

```sh
node --test ake-universal-installer/test/cli.test.mjs
node --check ake-universal-installer/src/cli.mjs
```

The root `npm ci` command is only needed when installing dependencies for the other repository workspaces.

## Set up a project

The installer can create a new project and local knowledge copy. It writes only after explicit confirmation and preserves existing files:

```powershell
npm run setup:project -- --workspace "C:\work" --project-name demo --knowledge-source "C:\path\to\agent-knowledge-engine" --confirm
```

Review the proposed target and output. For connecting an existing project, agent discovery, and synchronization controls, see the [Universal Installer guide](universal-installer/README.md).

Project Bootstrap provides a separate plan/review/apply flow:

```sh
npm run bootstrap -- plan --target /absolute/path/to/project
npm run bootstrap -- apply --target /absolute/path/to/project --plan-file /absolute/path/to/plan.json --confirm
npm run bootstrap -- validate --target /absolute/path/to/project
```

`plan` and `validate` are read-only. `apply` requires a reviewed plan and confirmation. `init-git` initializes a local Git repository only; it does not commit or configure a remote.

## Knowledge search and MCP

```sh
npm run search -- "<query>"
npm run mcp
```

The root `.mcp.json` configures a local stdio server with read-oriented tools by default. Knowledge capture and rollback tools are disabled unless the server process explicitly receives `AI_SKILLS_ENABLE_MCP_WRITES=1`. The separate CLI exposes evidence-gated capture and rollback operations; review proposed content and provenance because the updater does not independently verify the truth of supplied claims. Hosts may retain tool inputs or logs under their own policies. See [Privacy](docs/PRIVACY.md).

Local search and brain state is ignored by Git under `.knowledge-updater/` and `.ai-skills-brain/`. Do not share those directories without reviewing their contents.

## Guarded synchronization

Universal Installer synchronization accepts canonical Markdown paths and uses explicit authorization flags. Planning does not write. Apply can modify files and optionally create a commit; rollback creates a Git revert; push sends a selected commit to a remote. These operations require explicit authorization and must be reviewed before use. See the package guide for exact commands and limits.

## Develop and verify

```sh
npm ci
npm test
npm run check
npm run validate
npm run integrity -- --check
```

`npm test` runs every workspace suite. `npm run check` performs the workspace syntax checks. `npm run validate` checks repository knowledge, approved skill discovery and mirror consistency, syntax checks, and release integrity data. `npm run integrity` regenerates the distribution and release-integrity manifests; review its diff before accepting generated changes.

The workspaces are `knowledge-updater`, `universal-installer`, `project-bootstrap`, `intelligence-engine`, and `skill-engine`. See each package README for commands and behavior.

## Support and limits

Codex-compatible Agent Skills and GitHub Copilot skill copies are documented, with eight skills approved for both. Their live host discovery and invocation have not been verified here. Ollama and local brain functions depend on the separately installed service and models. There is no formal OS support matrix; examples include PowerShell and POSIX shells, and operating-system permissions can affect filesystem tests such as symlink cases.

The repository does not silently enable production trust, automatic approval, unrestricted synchronization, or automatic publishing. The Intelligence Engine is experimental. Skill Engine production trust remains disabled. The MIT license does not independently establish third-party rights; review [Provenance and Rights](docs/PROVENANCE.md) and [Contribution guidance](CONTRIBUTING.md).

## Release status

The root package metadata identifies Agent Knowledge Engine version `1.4.0`, which remains the latest monorepo release. AKE Universal Installer is separately versioned at `1.0.0` in its [GitHub release](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/ake-universal-installer-v1.0.0). See [all GitHub Releases](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases) for the release history.

## Privacy and governance

- Do not add credentials, customer or personal data, private project rules, or private chat transcripts to shared guidance or test fixtures.
- Review generated project files, local indexes, logs, and other local state before committing or sharing them.
- See [Privacy and Data Handling](docs/PRIVACY.md), [Provenance and Rights](docs/PROVENANCE.md), and [Contribution guidance](CONTRIBUTING.md).
