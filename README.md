# Agent Knowledge Engine

Reusable engineering knowledge and tools for AI coding agents.

## Create a project

The engine is cloned once. Each project is created as a separate folder beside the engine and connects to that shared checkout.

Requirements: Git, Node.js 22 or newer, and npm 9 or newer.

### One-time setup

In PowerShell, choose the parent folder where you want the engine and your projects:

```powershell
New-Item -ItemType Directory -Path C:\main-workspace -Force | Out-Null
Set-Location C:\main-workspace
git clone https://github.com/EJprogrammer1231/agent-knowledge-engine.git
cd agent-knowledge-engine
npm ci
```

Run `npm ci` once from the engine folder. It installs the engine's dependencies. You do not run it again when creating another project.

### Create each project

From the engine folder, run:

```powershell
npm run project:start
```

Enter a project name and select GitHub Copilot, Codex, Claude Code, or all supported agents. The installer creates the project folder and the selected agent instructions and MCP configuration.

For example, if the engine is in `C:\main-workspace\agent-knowledge-engine` and you enter `my-app`, the folders will be:

- `C:\main-workspace\agent-knowledge-engine`
- `C:\main-workspace\my-app`

The new project connects to the shared engine. It does not contain a copied engine, an `AI-SKILLS` folder, or app framework dependencies. Open the folder in your selected coding agent and ask it to create the app you need.

The installer prints a PowerShell `Set-Location` command when it finishes. Run that command to enter the project. `npm run project:start` runs in a child process and cannot change the current PowerShell directory itself.

To create another project, return to the engine folder and run `npm run project:start` again. Choose a different project name.

### Use shared knowledge

The project instructions point the selected agent to the shared engine's MCP tools. Ask the agent to search the shared knowledge for a topic or task. For example, ask it to find guidance on secure API authentication. The server exposes `search_knowledge`, `brain_search`, and `brain_status` as read tools by default.

This makes the engine's knowledge searchable from the project. It does not install files into the agent's native Skills folder or prove that the host has loaded the MCP server. Check the agent's MCP panel or tool list first.

## Verify the agent connection

Open the generated project in the selected agent. Ask it to check the `agentKnowledgeEngine` MCP server and use `brain_status` or `search_knowledge`.

The installer verifies that it wrote a configuration pointing to the local engine checkout. It cannot verify from the installer whether Copilot, Codex, or Claude Code has loaded the configuration. The host may ask you to trust the project or approve the server. Confirm that the server tools appear in the host before relying on them.

See the official [Copilot MCP configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration), [Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp?surface=cli), and [Claude Code MCP guide](https://code.claude.com/docs/en/mcp) for host-specific trust and connection steps.

The configuration points to the engine's current local path. Keep that checkout in place. If you move it or use a different checkout on another computer, run the project setup again and replace the named `agentKnowledgeEngine` entry when prompted. Review the local path before committing `.mcp.json` or `.codex/config.toml` to a shared repository.

## Troubleshooting

- **Dependencies are missing:** run `npm ci` from the engine folder, then rerun `npm run project:start`.
- **Project name already exists:** enter the same name to configure that folder while preserving unrelated files, or choose a new name. Existing agent instruction files are kept.
- **An MCP entry conflicts:** type `REPLACE` only if you want the installer to replace that named `agentKnowledgeEngine` entry. Other configuration entries are preserved.
- **The existing `.mcp.json` has comments or invalid JSON:** the installer stops before writing files. Save it as valid JSON, then rerun setup.
- **MCP tools do not appear:** confirm the engine folder still exists at the configured path, trust the project if the host asks, and restart or refresh the MCP server list in the host.
- **PowerShell blocks `npm.ps1`:** use `npm.cmd ci` and `npm.cmd run project:start` from the engine folder.

## Repository tools

The repository also includes the [Knowledge Updater](knowledge-updater/README.md), [Universal Installer](universal-installer/README.md), [Project Bootstrap](project-bootstrap/README.md), [Intelligence Engine](intelligence-engine/README.md), and [Universal Skills Engine](skill-engine/README.md). The repository's discoverable Codex and Copilot skills are listed in the [skill index](09-shared-knowledge/skill-index.md).

## Develop and test

From the engine folder, run:

```powershell
npm test
npm run check
```

See [contribution guidance](CONTRIBUTING.md) before changing reusable knowledge.

## Security and privacy

The generated MCP server is configured with knowledge write tools disabled. Project configuration runs the local Node.js process from your account; review it and trust only engine checkouts you control. The installer does not change global agent settings or copy knowledge into projects. Filesystem checks do not guarantee cross-account isolation or protection from concurrent path changes.

Review project files and local configuration before sharing. Do not add secrets, private project rules, or personal data to reusable guidance.

## License

MIT. See [LICENSE](LICENSE), [provenance](docs/PROVENANCE.md), and [contribution guidance](CONTRIBUTING.md).
