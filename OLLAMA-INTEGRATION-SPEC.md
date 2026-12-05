# Ollama Integration Specification

## Purpose

Ollama is an optional local model provider. It is not a coding agent and is independent from Codex, Claude, and Copilot integration.

## Components

- AI-SKILLS core: canonical knowledge and governance.
- Project context: project-local instructions and metadata.
- Coding agents: tools such as Codex.
- Local runtime: Ollama.
- Model provider: the selected Ollama model.
- MCP servers: separate, explicitly authorized tool integrations.
- Knowledge retrieval: relevant local Markdown and skill lookup.

## Adapter Contract

The optional adapter implements:

- `detect()`
- `inspectRuntime()`
- `listModels()`
- `inspectCapabilities()`
- `testConnection()`
- `generate()`
- `embed()`
- `healthCheck()`

## Network and Security

- Default endpoint is loopback-only `http://127.0.0.1:11434`.
- Non-loopback HTTP endpoints are rejected.
- HTTPS is allowed only for explicit configuration.
- The adapter never changes Ollama binding or publishes an API.
- It never downloads or removes models.
- Generation and embeddings use explicit installed model names.
- Embedding or generation failure falls back to lexical retrieval or extractive context; the adapter never silently claims semantic success.
- Requests use short default timeouts.
- Ollama access is loopback-only by default; private project context is not transmitted to a cloud provider or mixed into shared knowledge.

## Status Model

- `DETECTED`: the Ollama executable was found.
- `API_REACHABLE`: `/api/version` and model discovery succeeded.
- `UNAVAILABLE`: executable or service/API evidence is missing.
- `FUNCTIONALLY_VERIFIED`: an explicit Ollama generation returned a valid response.
- `NEEDS_USER_ACTION`: the runtime is not reachable or a model is missing.

Executable or configuration presence never proves generation works.

## Knowledge Workflow

Future retrieval-assisted generation should use:

```text
User task
-> project context
-> relevant AI-SKILLS retrieval
-> bounded context assembly
-> selected Ollama model
-> response
-> evidence and governance validation
```

The implemented MCP `brain_search` flow runs task analysis, hybrid lexical/embedding/graph retrieval, source selection, bounded context summarization, and a final source-hash validation. Context packages include canonical source paths and SHA-256 hashes. Ollama-generated summaries are labeled unverified and not authoritative. Full knowledge directories must not be loaded unbounded.

The embedding store is local and keyed to the source file hash, chunk hash, and model name. Changed or removed approved sources trigger a safe index rebuild before delivery. The `nomic-embed-text:latest` model is used only when already installed; no download or pull is performed.
