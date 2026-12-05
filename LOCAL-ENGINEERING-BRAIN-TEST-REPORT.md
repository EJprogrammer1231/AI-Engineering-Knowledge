# Local Engineering Brain Test Report

## Automated Tests

- Universal Installer suite: 25 tests passed, 0 failed.
- Knowledge and graph persistence tests passed.
- Task-aware retrieval provenance tests passed.
- Secret-bearing document rejection passed.
- Explicit bounded Ollama summarization test passed.
- Brain benchmark estimate test passed.
- CLI rebuild/search test passed.

## Live Repository Check

Observed:

- 78 knowledge nodes indexed.
- 623 graph edges created.
- Persistent index and graph files created under `.ai-skills-brain/`.
- Live MCP `brain_status` response returned 78 nodes and 623 edges.
- Live task search returned source references and provenance.

## Live Benchmark

The benchmark task `authentication security testing verification` measured:

- 144039 available knowledge bytes.
- 35977 full-context estimated tokens.
- 403 task-aware estimated tokens.
- 705 task-aware-with-graph estimated tokens.
- 98.88% estimated task-package reduction.
- 98.04% estimated graph-package reduction.

These reductions are character-based estimates.

## Limitations

- No Codex live task or tool-discovery acceptance run is implemented yet.
- No provider context-window measurement was performed.
- Ollama summarization behavior is unit-tested with a mock and not used for live repository indexing.
- Graph relationships are lexical shared-term relationships, not semantic embeddings.
- Embeddings/vector storage remain future work, not a missing dependency.
