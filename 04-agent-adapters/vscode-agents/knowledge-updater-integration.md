# VS Code AI Assistant Integration

AI-SKILLS provides standard Agent Skills under `.agents/skills/`, always-on project instructions in `.github/copilot-instructions.md`, and a local MCP server for knowledge retrieval. Open the AI-SKILLS folder as the workspace. The root `.mcp.json` exposes `search_knowledge`, `brain_search`, and `brain_status` only. Confirm those tools in the selected host after starting a new session; configuration presence alone does not establish discovery.

Knowledge-writing and rollback tools are disabled by the MCP server unless its process receives `AI_SKILLS_ENABLE_MCP_WRITES=1`. Do not enable that opt-in without reviewing the host's approval, workspace-trust, and logging behavior. The local CLI remains available for explicit evidence-gated updates. Agent Skill support and MCP availability depend on the selected harness, VS Code version, workspace trust, and organization policy.

The portable skill is `.agents/skills/knowledge-updater/SKILL.md`. Compatible assistants can follow it and call the local CLI when no MCP tool connection is available. Run `node knowledge-updater/src/cli.mjs search "query"` to retrieve relevant guidance. To capture a lesson, create a JSON file following the skill's schema and run `node knowledge-updater/src/cli.mjs capture path-to-record.json`. Updates are limited to existing canonical Markdown in approved knowledge categories.

The updater never reads assistant transcripts. An assistant submits a structured summary, observed evidence, and verification results through the tool or CLI. The updater checks required fields, applicability, minimum quality, duplicate text, path boundaries, and secret-like content; those deterministic checks cannot independently confirm that supplied evidence is true. Do not submit private prompts, transcripts, credentials, or personal data.

Use `node knowledge-updater/src/cli.mjs watch` to monitor canonical Markdown changes and refresh the lexical retrieval index. Search always reads the current Markdown and rebuilds stale index data. Before relying on a provider integration, run the updater tests and verify the MCP tools or CLI in that exact assistant and workspace.
