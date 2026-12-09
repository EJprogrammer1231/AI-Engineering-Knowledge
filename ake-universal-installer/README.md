# AKE Universal Installer

> Legacy utility: this package only installs instruction files into an existing project. It does not create a sibling project or connect it to the shared Agent Knowledge Engine. For the current workflow, use the repository-root commands in [README.md](../README.md): `npm ci`, then `npm run project:start`.

AKE Universal Installer v1.1.0 provides an interactive, one-time project setup for project-local AI agent instruction files, plus a separate selection-only Connect command. It does not install AI agent applications, copy AKE knowledge files, or change global/user settings.

## What setup does

Run `install` in a terminal. The wizard asks for a project name, an existing project folder, and one or more supported agents. It shows the exact file paths and contents before asking for confirmation.

| Agent | Project-local file created |
|---|---|
| OpenAI Codex | `AGENTS.md` |
| GitHub Copilot | `.github/copilot-instructions.md` |
| Claude Code | `CLAUDE.md` |

If any selected file already exists, setup stops and leaves all project files unchanged. The files are ordinary project instructions that can be reviewed and committed so the rest of the project team receives them. Creating an instruction file does not install or verify the selected agent application.

## Requirements and quick start

- Node.js 22 or newer. CI targets maintained LTS lines 22, 24, and 26. See the [official Node.js release schedule](https://github.com/nodejs/Release#release-schedule).
- Connect accepts absolute Windows drive/UNC paths and POSIX paths. Setup requires an existing local project directory; on Windows, use a drive-rooted path (UNC and device paths are rejected). Local development checks have run on Windows; CI also runs on Ubuntu.
- No npm dependencies are required.

Clone this repository or download the [v1.1.0 source archive](https://github.com/EJprogrammer1231/agent-knowledge-engine/releases/tag/ake-universal-installer-v1.1.0). No separate package installation is needed.

From the repository root:

```powershell
node ake-universal-installer/src/cli.mjs install
```

Or from this directory:

```sh
npm run setup
```

The target project folder must already exist. To set up a new project, create its directory first, then point the wizard to it. Enter `q` at a prompt or answer `n` at confirmation to cancel without writing files.

After confirmation, the CLI prints the files it created, for example:

```text
Install complete. Created: AGENTS.md, .github/copilot-instructions.md
Commit the selected instruction files if the other project developers should receive them.
```

The selected project instructions are generated from AKE templates and include the entered project name. Only the selected files are created. Setup does not read project source files, inspect host configuration, install dependencies, copy the AKE repository or knowledge base, run project code, start services, or use the network.

## Connect and preflight

Connect remains a distinct, syntax-only selection command. From the repository root:

```powershell
node ake-universal-installer/src/cli.mjs connect --source "C:\work\agent-knowledge-engine" --target "C:\work\my-project"
```

`--target` is optional. Connect reports `CONNECT_SELECTED` after absolute-path syntax validation only; it does not check whether either path exists or is a valid checkout. A requested dependency preflight returns `PREFLIGHT_INCOMPLETE` with `DEPENDENCIES_UNKNOWN` because an approved inventory, predicate, and read boundary are not defined. A requested host preview returns `PREFLIGHT_INCOMPLETE` with `HOST_CONFIG_UNSUPPORTED`; no host file is opened.

The CLI does not emit `CONNECTED`, `SERVER_STARTED`, `TOOLS_VISIBLE`, or `FUNCTIONALLY_VERIFIED`. Project setup and Connect do not establish functional agent integration.

## Security model and limitations

Setup writes only after preview and explicit confirmation. It checks the selected project directory and selected output paths, rejects symbolic-link/junction directories in the project path and selected `.github` directory, refuses existing selected files, and opens output files in exclusive create-only mode. No selected file is overwritten. Global agent configuration and MCP configuration are not accessed.

These checks do not establish race safety, cross-account isolation, atomic multi-file installation, or crash safety. Another process can change a path while setup runs. If a later write fails after an earlier selected file was created, the installer preserves the created file and reports it; it does not automatically delete or roll back project data. Use a trusted local project folder and review the preview before confirming.

Path selection and setup do not prove that an agent is installed, discovers the file in a particular client, or follows its contents. Provider-specific behavior varies by client. Official file conventions are documented by [OpenAI Codex](https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide), [GitHub Copilot](https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions), and [Claude Code](https://code.claude.com/docs/en/overview).

## Development and tests

From this directory:

```sh
npm test
npm run check
```

The package uses Node.js built-ins only. Tests cover path selection, preflight status boundaries, input validation, setup planning, cancellation, confirmation, create-only behavior, and existing-file conflicts.

## Troubleshooting

- **Project folder does not exist.** Create the folder first and run `install` again.
- **A selected agent file already exists.** Review and preserve that file; choose only agents whose instruction files are not already present.
- **The command returns `PREFLIGHT_INCOMPLETE`.** This is expected while the dependency inventory, predicate, or requested host read boundary remains undefined. The CLI does not inspect files to guess.
- **The command exits with code 2.** Input was invalid, a project path could not be inspected, or a requested read-only inspection is unavailable. Review the error and JSON result.

## Contribution, license, and release

Contributions follow the repository's [contribution guide](../CONTRIBUTING.md). This package is distributed under the repository's [MIT license](../LICENSE). See the [release notes](RELEASE_NOTES.md) and [changelog](CHANGELOG.md).

The instruction-file locations follow the documented conventions for [Codex](https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide), [GitHub Copilot](https://docs.github.com/en/copilot/concepts/prompting-and-context/custom-instructions), and [Claude Code](https://code.claude.com/docs/en/overview). Client support varies; the installer does not verify host discovery or behavior.
