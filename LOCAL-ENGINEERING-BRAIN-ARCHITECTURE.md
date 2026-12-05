# Local Engineering Knowledge Brain Architecture

## Purpose

The AI-SKILLS brain creates a persistent, provider-neutral local retrieval layer for coding agents. It stores approved reusable knowledge as source-referenced nodes and chunks, related-knowledge edges, extractive summaries, hashes, versions, local embeddings, and retrieval provenance.

Ollama is an optional local embedding and summarization provider. It does not own or replace canonical knowledge, and generated text is never authoritative.

## Storage

The local state is stored under `.ai-skills-brain/`:

- `index.json`: persistent node index, summaries, hashes, timestamps, and processing state;
- `knowledge-graph.json`: graph nodes and relationship edges;
- `embeddings.json`: local vectors keyed by chunk, source hash, chunk hash, and model;
- `retrievals.jsonl`: append-only task retrieval provenance.

Runtime state is ignored by Git. Canonical Markdown remains in the knowledge repository.

## Ingestion

The brain indexes approved reusable folders and approved Agent Skill entry points as bounded Markdown chunks. It rejects Markdown containing credential, secret, or personal-email patterns. Embeddings are stored only under the ignored local brain state directory.

Generated summaries are not authoritative. Every delivered item includes the canonical source path, source hash, source version, and summary method.

## Retrieval

Retrieval combines lexical overlap, cosine similarity from the configured local embedding model, and bounded graph expansion. It deduplicates by source node, ranks by combined relevance, enforces a context character budget, detects changed or removed source files, rebuilds stale indexes, and validates source hashes immediately before delivery. Retrieval logs keep query/context hashes rather than raw task or project-context text.

The MCP interface exposes `brain_search` and `brain_status`. `brain_search` analyzes the task locally, retrieves approved knowledge, selects relevant nodes, requests a bounded local summary when available, validates source hashes, and returns a compact context package plus explicit provenance. Project context is a local ranking signal only; it is not indexed or sent to Ollama. Ollama unavailability falls back to lexical/graph retrieval.

## Ollama Processing

Use `brain index --embedding-model nomic-embed-text:latest` to explicitly build semantic vectors. The MCP integration uses the already-installed `nomic-embed-text:latest` model when available and `qwen3:4b` for task analysis and context summarization. Model calls use the loopback adapter; missing models or runtime failures do not trigger downloads and are reported as lexical fallback. Optional indexing summaries remain bounded to five changed documents per pass.

No model is downloaded. The 60-second generation/embedding timeout and loopback endpoint safeguards apply.

## Benchmarks

Benchmarks compare:

- complete indexed Markdown text;
- task-aware source summaries;
- task-aware summaries with graph additions.

Sizes use 4 characters per estimated token. They are repeatable local estimates and do not claim provider context consumption or token billing. Agent-consumed context and actual provider token counts require a live coding-agent experiment and must be reported separately.
