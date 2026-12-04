# Agent Integration Contract

This directory defines expected behavior, not guaranteed automatic integration.

An agent adapter should specify:
- How the agent is instructed to read `MASTER-PROMPT.md`
- How skills are discovered and selected
- Which filesystem, terminal, network, and repository permissions exist
- Which actions require confirmation
- How tool failures and unavailable files are reported
- How evidence, tests, and diffs are surfaced
- How knowledge candidates are proposed without silent promotion
- How platform-specific instruction precedence is handled

Never assume that installing these Markdown files automatically changes an agent's behavior. Test the integration with a harmless sample task.

The local Markdown knowledge updater is described in [`vscode-agents/knowledge-updater-integration.md`](./vscode-agents/knowledge-updater-integration.md). It exposes search, qualified knowledge capture, and rollback through MCP and a portable CLI. It accepts structured evidence from an assistant; it does not access private prompts, tool payloads, or chat transcripts. The configured VS Code integration has not been exercised in a live assistant host in this workspace.
