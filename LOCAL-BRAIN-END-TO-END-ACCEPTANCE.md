# Local Brain End-to-End Acceptance

**Investigation date:** 2026-12-05  
**Overall status: NOT ACCEPTED — local checks pass; Codex delivery and coding experiment are blocked.**

No separate dated “Local Knowledge Brain Milestone Work Log” was found in the workspace search; the existing reports and saved experiment artifacts were used as the available baseline.

## Acceptance matrix

| Criterion | Result | Evidence |
|---|---|---|
| Local knowledge index and provenance | Pass | MCP `brain_status` reports 78 nodes, 222 chunks, 222 vectors, 623 edges, Nomic 768-dimension model, no stale sources. Earlier package evidence includes source references and SHA-256 hashes with validation passing. |
| Candidate MCP startup and tool catalog | Pass, server-level only | Node v24.21.0 starts the candidate stdio server; `initialize`, `tools/list`, and `brain_status` succeeded. `brain_search` appeared in the server's catalog. |
| Actual Codex MCP discovery and invocation | **Not verified** | `codex` not found on PATH; no workspace Codex session available. MCP configuration and direct server listing do not prove agent discovery. |
| Relevant knowledge returned to an actual coding agent | **Not verified** | Earlier direct JSON-RPC retrieval was relevant and source-validated, but no Codex turn received it. |
| Agent uses retrieved guidance | **Not verified** | No Codex tool call, response, or implementation evidence. |
| Synthetic implementation and independent tests | **Blocked** | Seed, A, and B each retain the same TODO and six identical tests; each suite reports 0 passed and 6 failed. |
| Honest token and latency accounting | Pass | Local Ollama measurements and estimated package size are separated from unavailable agent usage; no savings or A/B quality claim. |
| Security/privacy regression coverage | Pass for tested cases | Universal Installer and Knowledge Updater suites pass; see test totals below. |

## Codex and context blockers

- The current environment has no `codex` executable on PATH and no workspace Codex session. No authorized Codex tool-discovery or invocation path was available to this investigation.
- Earlier saved event evidence reports a **4,849-token** request rejected against a **4,096-token** available context limit, with five reconnect attempts and a failed turn. A `qwen3:4b` model-metadata fallback warning was also recorded. The prior report mentions a missing optional code-mode host; it was not independently reproduced.
- `ollama show qwen3:4b --modelfile` showed no `num_ctx`/context parameter. The evidence does not establish whether model choice, runtime, execution mode, model configuration, request settings, or local hardware caused the 4,096 limit. No global or per-run context setting was altered.
- A prior remote attempt returned HTTP 401 and contained the synthetic registration-validation task. The available record cannot establish whether request content reached a cloud service; no claim that no data reached a cloud service is made. No credentials were accessed and no authentication fix was attempted.

## Exact validation performed

| Command / check | Result |
|---|---|
| `npm test` in `universal-installer` | **35 tests, 35 passed, 0 failed** |
| `npm run check` in `universal-installer` | Passed |
| `npm test` in `knowledge-updater` | **34 tests, 34 passed, 0 failed** |
| `node scripts\validate-knowledge.mjs` in candidate | Passed: 34 indexed Markdown references, 124 Markdown files, 7 classified Agent Skills |
| Same command in active `AI-SKILLS` | Passed: 34 indexed references, 133 Markdown files, 7 classified Agent Skills |
| `node --check knowledge-updater\src\mcp-server.mjs` | Passed |
| Candidate MCP stdio `initialize` / `tools/list` / `brain_status` smoke | Passed; this is not Codex integration |
| `npm test` in seed, A, and B | **Each 6 tests, 0 passed, 6 failed**, from the unchanged TODO implementation |
| `git diff --check` in candidate | Passed; existing worktree changes were present and preserved |

Relevant passing regression cases cover secret-bearing knowledge rejection, sensitive-task filtering, project-context isolation, source/provenance handling, refusal of non-loopback HTTP Ollama endpoints, and guarded knowledge publication. There is no separate MCP integration test suite; the stdio smoke is the direct check run here.

## Security and governance

- Ollama remains local-only through the existing loopback-only HTTP policy; no global Ollama configuration was changed and no model was downloaded.
- Shared knowledge indexing and source-hash validation remained local. No project-private data was added to the shared knowledge corpus.
- The MCP server was only smoke-tested for initialization, tool listing, and status; no knowledge was written, published, or promoted.
- No Copilot integration was enabled. Nothing was pushed or published.
- Existing modified and untracked workspace files were preserved.

## Final acceptance decision

**NOT ACCEPTED.** The required final gate needs an actual authorized Codex session to discover and invoke `brain_search`, receive relevant source-backed guidance, demonstrate its use in a real development task, and independently pass the six acceptance tests. Neither experiment arm could execute in this environment, so no successful implementation is claimed.
