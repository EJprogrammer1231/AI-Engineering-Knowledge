# Knowledge Updater

Knowledge Updater searches canonical AI-SKILLS Markdown and supports evidence-gated updates through a local CLI and stdio MCP server. It uses Node.js built-ins and has no external package dependencies.

## Requirements

- Node.js 20 or newer.
- Run installation, checks, and commands from the repository root. The root npm workspace installs and links all five packages.

```text
npm install
npm test
npm run validate
```

The root `npm test` command runs tests for every workspace. `npm run validate` validates repository links and Agent Skill discovery/mirrors, then runs workspace syntax checks and verifies release integrity data.

## Search

```text
npm run search -- "JavaScript async error handling"
```

Equivalent direct command:

```text
node knowledge-updater/src/cli.mjs search "JavaScript async error handling"
```

Search uses the current canonical Markdown and refreshes stale local index data. It does not read assistant chat history. Local index files are stored under `.knowledge-updater/` and are excluded from the distribution. Search can write or refresh the ignored `.knowledge-updater/index.json` cache; treat it as local runtime state and review it before sharing a workspace.

## MCP integration

The repository-root `.mcp.json` starts the local server with Node.js. The default configuration exposes only read-oriented tools: `search_knowledge`, `brain_search`, and `brain_status`. Open this repository root in a supported MCP host and confirm discovery in that host; configuration presence alone does not prove that the host loaded it.

`brain_search` can use Ollama when it is already installed and reachable. Without it, lexical and graph retrieval remain available. No model is downloaded automatically. The brain stores local indexes under `.ai-skills-brain/`.

Knowledge capture and rollback are intentionally not exposed over MCP by default. To opt in for a reviewed local host, set `AI_SKILLS_ENABLE_MCP_WRITES=1` in that server process; the repository configuration does not set it. The CLI remains available for explicitly requested, evidence-gated operations:

```text
node knowledge-updater/src/cli.mjs capture <record.json>
node knowledge-updater/src/cli.mjs capture-provider <copilot|codex> <event.json>
node knowledge-updater/src/cli.mjs rollback <update-id>
```

The updater validates scope, required evidence, source paths, and content patterns, but does not independently verify claims supplied by a caller. Review any proposed canonical change and its provenance. Rollback is an explicit local write that restores a recorded prior version; it does not authorize or publish a change.

## Privacy

Keep credentials, personal data, private project rules, chat transcripts, and sensitive logs out of shared guidance and test fixtures. MCP and retrieval data remain local by default, but the selected host may retain tool inputs or logs according to its own behavior. See [Privacy and Data Handling](../docs/PRIVACY.md) and [Provenance and Rights](../docs/PROVENANCE.md).
