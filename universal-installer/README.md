# Universal Installer

The installer creates a project folder beside the shared Agent Knowledge Engine checkout and connects the AI agents you select. The beginner setup is in the repository [README](../README.md): clone once, run `npm ci` once, then use `npm run project:start` for each project.

## Project setup behavior

`npm run project:start` asks for a project name and agent selection. It creates or configures that sibling folder and writes only the selected project-level files:

| Agent | Project files |
|---|---|
| GitHub Copilot | `.mcp.json`, `.github/copilot-instructions.md` |
| Codex | `.codex/config.toml`, `AGENTS.md` |
| Claude Code | `.mcp.json`, `CLAUDE.md` |

Copilot and Claude Code share one `.mcp.json` file when both are selected. Existing unrelated configuration and project files are preserved. Existing agent instruction files are left unchanged. If the `agentKnowledgeEngine` MCP entry already exists with different settings, the installer asks for the exact response `REPLACE` before changing only that entry.

The MCP configuration points to the current local engine checkout. It sets `AI_SKILLS_ENABLE_MCP_WRITES=0`; only `search_knowledge`, `brain_search`, and `brain_status` are enabled in Codex. This creates local configuration, but it does not prove that an agent host recognized the server or loaded its tools. The host may ask you to trust the project or approve MCP access.

Generated agent instructions point to the sibling engine checkout using a relative path. They require the agent to read the engine's `AGENTS.md`, master prompt, operating contract, skill index, and `knowledge-updater` skill before nontrivial work, then retrieve task-relevant guidance with `search_knowledge` or `brain_search`. If MCP is unavailable, the instructions give the local CLI search command. Existing instruction files are preserved and are not rewritten by setup.

No engine repository or `AI-SKILLS` folder is copied into a project. The generated folder has agent setup files only; it does not choose an application framework or install project dependencies.

The selected agent can search the shared knowledge through the MCP tools `search_knowledge`, `brain_search`, and `brain_status`. The generated instructions explicitly direct the agent to the checkout's skill file; this does not install Skills into a host's native Skills directory or prove that the host loaded the MCP server.

The npm child process cannot change the calling PowerShell session's current directory. The command prints a `Set-Location` command to run after setup.

## Additional installer tools

The workspace also contains guarded knowledge synchronization and local knowledge-brain commands. Their flags and operational limits are documented here for repository maintainers; they are not required for project setup.

From the engine root:

```powershell
npm run brain -- status
npm run ollama -- status
```

The brain status command reports local index state. Ollama is optional and must already be installed and running for Ollama-backed features. The installer does not download models or change global Ollama settings.

Guarded synchronization entry points remain available through `node universal-installer/src/cli.mjs sync-plan`, `sync-apply`, `sync-rollback`, `sync-push`, and `sync-verify`. They are not part of project creation. Review the CLI usage and synchronization code before using write or push operations.
