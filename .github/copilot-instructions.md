# AI-SKILLS Knowledge Updater

For meaningful engineering work, search relevant approved guidance with the `search_knowledge` MCP tool before implementation, or use `node knowledge-updater/src/cli.mjs search "query"` when MCP is unavailable.

At the end of a successful task, assess whether the work produced a reusable lesson supported by inspected changes and an observed passing check. If so, capture it with `capture_provider_event` using the version 1 event contract in `04-agent-adapters/provider-event-contract.md`, or use `capture_verified_knowledge` for compatibility. Supply only observed changed files, evidence, applicability, limitations, and verification command/results. The shared updater reports `applied`, `duplicate`, `conflict`, `insufficient-evidence`, or `rejected`; only `applied` changes canonical Markdown. Do not copy private prompts, chat transcripts, credentials, or personal data, and do not retry rejected or uncertain lessons with weaker claims.

The updater retains the prior Markdown and provenance under `12-archive/knowledge-updater-history/` and returns a rollback ID. If no lesson meets the criteria, make no knowledge update. Instructions guide model behavior and are not a correctness or security guarantee; review the resulting change.
