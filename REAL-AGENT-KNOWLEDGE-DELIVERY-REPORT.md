# Real Agent Knowledge Delivery Report

**Investigation date:** 2026-12-05  
**Milestone status: NOT ACCEPTED**

No separate dated “Local Knowledge Brain Milestone Work Log” was found in the workspace search; this update uses the existing milestone reports and saved experiment artifacts as evidence.

## Decision

The local knowledge brain and candidate MCP process pass their local checks, but no authorized Codex session was available in this environment. No agent-visible tool discovery, Codex invocation of `brain_search`, knowledge use, or completed coding experiment is evidenced. The final acceptance criteria therefore remain unmet.

## Codex environment diagnosis

- `Get-Command codex` found no Codex executable on PATH. The VS Code CLI is installed, but the workspace-scoped session lookup returned no sessions; the available session tools do not establish an actual Codex execution path.
- The saved earlier local-run event log records a request of **4,849 tokens** rejected against an available context size of **4,096 tokens**, followed by five reconnect attempts and a failed turn. It also records a `qwen3:4b` model-metadata fallback warning.
- The saved prior reports record that local Codex/Ollama execution reported a missing optional code-mode host. That warning could not be independently reproduced because no Codex executable/session was available.
- The current local Ollama installation has `qwen3:4b` and `nomic-embed-text:latest`. `ollama show qwen3:4b --modelfile` showed no `num_ctx` or context parameter; the observed 4,096 limit cannot be attributed conclusively to the selected model, runtime, execution mode, model configuration, request settings, or local hardware from the available evidence. No context setting was changed.
- Candidate MCP startup was verified with Node.js v24.21.0 (the Knowledge Updater package declares Node >=20). Its `.mcp.json` launches `node knowledge-updater/src/mcp-server.mjs`; `brain_search` additionally depends on the local Ollama service and installed models. Direct stdio startup works. This does not prove Codex compatibility or discovery.

No Codex authentication was attempted or changed during this investigation. The prior recorded remote attempt received HTTP 401 and its content was the synthetic registration-validation task. The available record does not establish whether any request content reached a cloud service; this report makes no “no data reached cloud” claim. No credentials were accessed or recorded, and no global Codex or Ollama configuration was changed.

## MCP and knowledge evidence

- A local MCP stdio smoke exchange completed `initialize`, `tools/list`, and `tools/call` for `brain_status`. The server returned its tool catalog, including `brain_search`, and reported **78 nodes, 222 chunks, 222 vectors, 623 graph edges**, with `nomic-embed-text:latest`; there were no stale sources.
- This proves local server startup and server-side tool advertisement only. There was no actual Codex session, no Codex tool list, and no Codex `brain_search` call.
- Earlier recorded direct JSON-RPC evidence invoked `brain_search` outside Codex and returned task-relevant AI-SKILLS guidance with source references and SHA-256 hashes. Source-hash validation passed. This direct call does not count as Codex invocation or prove an agent used the knowledge.

## Synthetic experiment

The seed, A arm, and B arm were not edited. Their six acceptance-test files have identical SHA-256 `CF39DE9613FF9F77AE9BF079927A5CF5DAAF42A034EFD9FE8A4264617F3E8517`; their implementation files have identical SHA-256 `4AD3CD5D88A148644C5789AAED30B5B635E5CE8B717559158A0441844D3398FE`.

| Arm | Agent run | Acceptance tests | Result |
|---|---|---:|---|
| Seed | None | 0/6 passed; 6 failed | Expected `TODO: implement registration input validation` failures |
| A — no retrieval | None | 0/6 passed; 6 failed | Same unchanged seed; no agent implementation |
| B — brain retrieval | None | 0/6 passed; 6 failed | Same unchanged seed; no agent implementation |

No agent input tokens, implementation quality, or A/B latency can be reported. No implementation was fabricated. The earlier local brain run reported 34 embedding prompt tokens (~15 ms), 87 task-analysis prompt tokens and 128 generated tokens (~1.414 s), 778 summary prompt tokens and 65 generated tokens (~0.644 s), and a 683-character context package (~171 estimated tokens). These are historical local Ollama/package measurements, not Codex input tokens and not A/B measurements. The earlier retrieval identified Security Engineering and Node.js/Express guidance as relevant; relevance was a manual judgment for one query.

## Regression validation

| Command / check | Exact result |
|---|---|
| `npm test` in `universal-installer` | **35 tests, 35 passed, 0 failed** |
| `npm run check` in `universal-installer` | Passed |
| `npm test` in `knowledge-updater` | **34 tests, 34 passed, 0 failed** |
| `node scripts\validate-knowledge.mjs` in candidate | Passed: 34 indexed references, 124 Markdown files, 7 classified Agent Skills |
| Same validation in active `AI-SKILLS` | Passed: 34 indexed references, 133 Markdown files, 7 classified Agent Skills |
| `node --check knowledge-updater\src\mcp-server.mjs` | Passed |
| MCP stdio `initialize` / `tools/list` / `brain_status` smoke | Passed; not an agent integration test |
| Seed, A, and B `npm test` | **Each 6 tests, 0 passed, 6 failed**, all from the unchanged TODO seed |
| `git diff --check` in candidate | Passed; pre-existing tracked/untracked worktree changes were present and preserved |

Relevant regression coverage includes loopback-only Ollama HTTP enforcement, secret-bearing knowledge rejection, sensitive-task filtering, project-context isolation, provenance/source-hash behavior, and guarded knowledge publication. No separate MCP integration test suite exists; the stdio smoke above is the integration check performed here.

## Follow-up required

Run both arms in a supported, authorized Codex session with project/run-isolated MCP configuration. Capture the agent-visible tool list, actual `brain_search` call and source-backed result, agent response showing use of the guidance, comparable token/latency data, and independently passing six-test suites. Until then, keep the milestone **NOT ACCEPTED**.
