# Codex Adapter Notes

Codex supports repository guidance through `AGENTS.md` and repository skills under `.agents/skills/`. In a repository workspace, it discovers project skills from the working directory and relevant parent directories. The repository `AGENTS.md` should stay concise and route Codex to the canonical `MASTER-PROMPT.md` and skill index.

To use this package, open the AI-SKILLS repository (or a project that has a deliberate link to its guidance) as the Codex workspace. Check `/skills` or explicitly invoke a skill with `$skill-name`, then confirm the selected guidance is relevant. For capture, prepare a version 1 Codex event JSON and run `node knowledge-updater/src/cli.mjs capture-provider codex <event.json>` from this checkout. The Codex adapter validates the provider envelope and forwards the event to the shared evaluator; it does not scrape private transcripts or infer file changes and test outcomes. A file's presence alone does not prove that this checkout is recognized as a repository, that the host discovered a skill, or that another project can access this package. Verify behavior in the installed Codex version and workspace.

The local CLI adapter is included in this checkout and can be run without changing the user's global Codex configuration. Automatic Codex MCP discovery or lifecycle-hook invocation is not claimed by this repository integration. To add a native Codex MCP server for all workspaces, configure it in the user's Codex MCP settings using the official Codex CLI; this checkout does not edit that global configuration.

Official references: [Codex customization](https://learn.chatgpt.com/docs/customization/overview) and [Build skills](https://learn.chatgpt.com/docs/build-skills).
