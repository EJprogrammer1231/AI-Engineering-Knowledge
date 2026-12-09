# Agent Knowledge Engine

Reusable engineering knowledge, Agent Skills, and local tools for AI coding agents.

## Set up a project

AKE Universal Installer creates project-local instructions for the AI agents you select.

Requirements: Git and Node.js 22 or newer. From the repository root, run:

```sh
git clone https://github.com/EJprogrammer1231/agent-knowledge-engine.git
cd agent-knowledge-engine
node ake-universal-installer/src/cli.mjs install
```

The wizard asks for the project name, an existing project folder, and one or more agents. It shows the files it plans to create and their contents. Review the preview, then confirm to continue.

| Agent | Project file created |
|---|---|
| Codex | `AGENTS.md` |
| GitHub Copilot | `.github/copilot-instructions.md` |
| Claude Code | `CLAUDE.md` |

Commit the generated files to share the same project guidance with other developers. The project folder must already exist. Existing selected files are never overwritten.

This setup creates instruction files only. It does not install AI agent apps, copy the AKE knowledge base, or change global settings. No `npm install` or `npm ci` is needed to run this installer.

See the [AKE Universal Installer guide](ake-universal-installer/README.md) for details and limits. The current version is [v1.1.0](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/ake-universal-installer-v1.1.0).

## What is included

| Tool | Purpose |
|---|---|
| [Knowledge Updater](knowledge-updater/README.md) | Search and maintain reusable Markdown guidance with evidence gates. |
| [Universal Installer](universal-installer/README.md) | Set up local knowledge copies and manage guarded synchronization. |
| [Project Bootstrap](project-bootstrap/README.md) | Plan and apply project README, `AGENTS.md`, and `.gitignore` files. |
| [Intelligence Engine](intelligence-engine/README.md) | Experimental knowledge lifecycle and prioritization library. |
| [Universal Skills Engine](skill-engine/README.md) | Inventory, validate, and package Agent Skills. |

The repository also includes Codex and GitHub Copilot skills. See the [skill index](09-shared-knowledge/skill-index.md). Host discovery and invocation have not been verified for every agent.

## Develop and test

The root npm workspaces require Node.js 20 or newer and npm 9 or newer. They are `knowledge-updater`, `universal-installer`, `project-bootstrap`, `intelligence-engine`, and `skill-engine`.

From the repository root, install the dependencies and run the tests and checks for those workspaces:

```sh
npm ci
npm test
npm run check
```

`npm ci` uses the root lockfile. The AKE Universal Installer is separate from these five workspaces and has no npm dependencies. If you are only using its project setup wizard, run `node ake-universal-installer/src/cli.mjs install`; `npm ci` is not required. To run the AKE installer's own tests and checks from the repository root, use:

```sh
npm --prefix ake-universal-installer test
npm --prefix ake-universal-installer run check
```

The AKE installer requires Node.js 22 or newer. See its [guide](ake-universal-installer/README.md) for setup details.

Optional local knowledge retrieval uses Ollama, which must be installed separately. See the [Universal Installer guide](universal-installer/README.md).

## Security and privacy

AKE setup previews project-local instruction files and waits for confirmation. It does not overwrite selected files or write global agent settings. Filesystem checks do not guarantee race safety or cross-account isolation; use a trusted local project folder. See [Privacy](docs/PRIVACY.md) and [Security](ake-universal-installer/SECURITY.md).

Review generated project files and local indexes before sharing. Do not add secrets, private project rules, or personal data to reusable guidance.

## License

MIT. See [LICENSE](LICENSE), [provenance](docs/PROVENANCE.md), and [contribution guidance](CONTRIBUTING.md).
