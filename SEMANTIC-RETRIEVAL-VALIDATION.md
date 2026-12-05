# Semantic Retrieval Validation

## Result

**Semantic retrieval: VERIFIED locally.** Agent delivery through Codex is not verified; the local-only `CODEX-MCP-INTEGRATION-TEST.md` evidence is excluded from the public distribution.

## Live evidence

- The existing approved-knowledge index held 78 documents, 222 chunks, 222 persisted vectors, and 623 knowledge-graph edges.
- The already-installed `nomic-embed-text:latest` model returned 768-dimensional embeddings. No model was downloaded.
- The live MCP `brain_search` workflow generated a query embedding and retrieved Security Engineering and Node.js/Express guidance for a synthetic registration-validation task. Manual review judged both selected sources relevant (2 of 2 for this single query; not a benchmark).
- The returned 683-character context package included source references and SHA-256 hashes. Source revalidation succeeded before delivery. The generated summary was marked non-authoritative and retained the source references.
- The embedding request reported 34 prompt-evaluation tokens and approximately 15 ms in the recorded run. These are local embedding-model metrics, not coding-agent token usage.

## Fallback, freshness, and safety

- If Ollama embeddings are unavailable, retrieval falls back to lexical matching. The fallback is covered by a focused test.
- Source-change detection and safe index rebuild are covered by a test that changes an indexed file and verifies fresh context before delivery.
- A live task-analysis response hit its 128-token generation cap and did not satisfy the required JSON shape. The workflow rejected it and continued using the original task; this failure did not make generated text authoritative. A focused test also verifies invalid analysis and summary responses fall back to source-backed context.
- The index is scoped to approved shared knowledge; project-specific context is excluded from shared indexing. Sensitive task inputs are filtered from Ollama analysis, and raw project context is not written to retrieval logs.

## Limitations

The corpus counts and latency describe the local validation run, not a general performance guarantee. Relevance was manually assessed for one query. Codex has not been shown to consume the retrieved package.

Implementation and tests: [knowledge-brain.mjs](./universal-installer/src/knowledge-brain.mjs), [ollama-adapter.mjs](./universal-installer/src/ollama-adapter.mjs), and [knowledge-brain.test.mjs](./universal-installer/test/knowledge-brain.test.mjs).
