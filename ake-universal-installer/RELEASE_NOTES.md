# AKE Universal Installer v1.1.0

AKE Universal Installer v1.1.0 adds the guided project setup flow requested by the owner while keeping the original Connect behavior separate.

## Interactive project setup

From a repository clone or release archive with Node.js 22 or newer, run:

```powershell
node ake-universal-installer/src/cli.mjs install
```

The wizard asks for a project name, an existing project folder, and one or more agents: OpenAI Codex, GitHub Copilot, and Claude Code. It previews the exact instruction-file paths and content before asking whether to create them.

| Selected agent | Project-local file |
|---|---|
| OpenAI Codex | `AGENTS.md` |
| GitHub Copilot | `.github/copilot-instructions.md` |
| Claude Code | `CLAUDE.md` |

Only selected files are created. Existing selected files stop the installation without being changed. The new files can be committed to the project so its other developers receive the same instructions.

This setup does not create the project directory, install agent applications, copy AKE knowledge files, change global/user or MCP settings, install dependencies, run project code, or verify that an agent reads or follows the generated instructions.

## Connect and preflight

The existing selection command remains available:

```powershell
node ake-universal-installer/src/cli.mjs connect --source "C:\work\agent-knowledge-engine" --target "C:\work\my-project"
```

Connect validates absolute path syntax only and does not check path existence. Dependency preflight and host preview remain fail-closed when their required evidence and read boundaries are undefined.

## Security limits

Setup writes only after preview and explicit confirmation. It uses exclusive create-only file opens, does not overwrite selected existing files, rejects Windows UNC/device target paths, and refuses symbolic-link/junction directories in the project path or selected `.github` directory. These checks do not establish race safety, cross-account isolation, atomicity across multiple files, or crash safety. A later write failure may leave files already created; the installer reports them and does not delete or roll them back. Use a trusted local project folder.

## Runtime and dependencies

Node.js 22 or newer is required. The CLI uses Node.js built-ins and adds no runtime dependency. CI covers maintained Node.js LTS lines 22, 24, and 26.
