# Token Efficiency Comparison

**Investigation date:** 2026-12-05  
**Result: No valid A/B comparison is available.**

Neither coding-agent arm ran successfully. Codex was unavailable in the current environment (`Get-Command codex` found no executable and no workspace Codex session was available); the prior local event log reports a request of 4,849 tokens against a 4,096-token limit. The earlier remote attempt returned HTTP 401. No authentication or context workaround was attempted.

## A/B status

The seed, A (no retrieval), and B (brain retrieval) contain byte-identical implementation and six-test files:

- Test file SHA-256, all three: `CF39DE9613FF9F77AE9BF079927A5CF5DAAF42A034EFD9FE8A4264617F3E8517`
- Implementation SHA-256, all three: `4AD3CD5D88A148644C5789AAED30B5B635E5CE8B717559158A0441844D3398FE`

| Metric | A — no retrieval | B — brain retrieval |
|---|---:|---:|
| Actual agent input/output tokens | Unavailable; no agent turn | Unavailable; no agent turn |
| Estimated agent tokens | Not estimated; no actual comparable agent prompts/outputs | Not estimated; no actual comparable agent prompts/outputs |
| Local Ollama processing in a coding arm | None recorded | None recorded |
| Agent latency | Unavailable | Unavailable |
| Acceptance tests | 0/6 passed; 6 failed | 0/6 passed; 6 failed |
| Implementation quality / evidence of knowledge use | No implementation; not assessable | No implementation; no evidence of knowledge use |

Both failures are expected from the unchanged `TODO: implement registration input validation` seed; they are not successful coding results.

## Separate local retrieval measurements

The earlier recorded local brain run reported:

| Component | Recorded measurement | Classification |
|---|---:|---|
| Nomic query embedding | 34 prompt-evaluation tokens; approximately 15 ms | Local embedding-model usage |
| Qwen task analysis | 87 prompt-evaluation tokens; 128 generated tokens; approximately 1.414 s | Local Ollama usage |
| Qwen context summary | 778 prompt-evaluation tokens; 65 generated tokens; approximately 0.644 s | Local Ollama usage |
| Returned source-backed package | 683 characters; approximately 171 tokens by character estimate | Estimate only; not tokenizer- or provider-reported |
| Codex input/output | Unavailable | No successful Codex agent response |

The earlier retrieved material was judged manually relevant to the synthetic task (Security Engineering and Node.js/Express guidance). The package included canonical source references and SHA-256 hashes, which passed source validation. This is not evidence that an agent received or used that material. The local token figures above are historical measurements from the brain workflow, not measurements produced by the A/B coding runs, and must not be added together as agent input tokens.

## Context constraint

The saved local-run event log records an incoming request of **4,849 tokens** rejected against an available context size of **4,096 tokens**. The report does not identify whether the cap came from the selected model, runtime, execution mode, model configuration, request settings, or local hardware. `ollama show qwen3:4b --modelfile` showed no `num_ctx` setting. No context was increased, no global configuration was changed, and no context expansion is assumed safe or possible.

## Conclusion

No token-efficiency or quality advantage is claimed. A meaningful comparison requires the same authorized agent/model and comparable instructions in both arms, successful execution, the actual retrieved package in B, provider token counts where available (or the same clearly labeled estimator for both), measured latency, and independent post-run test results.
