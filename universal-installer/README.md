# Universal Installer

The installer creates a project and a project-local `AI-SKILLS/` knowledge copy without overwriting existing project files.

## Repository installation

Install the five workspace packages once from the repository root with `npm ci` (or `npm install` while developing). The installer is an npm workspace; do not install dependencies separately in this directory. From the root, run `npm run setup:project -- --workspace <absolute-path> --project-name <name> --knowledge-source <absolute-path> --confirm`.

## First-time setup

```powershell
node src/cli.mjs setup --workspace C:\work --project-name demo --knowledge-source C:\AI-SKILLS-PUBLIC-CANDIDATE --confirm
```

The command creates:

- `<workspace>\<project-name>\`
- `<workspace>\<project-name>\AI-SKILLS\`
- Project guidance only when the target files do not already exist.
- Optional adapter guidance for agents detected on the machine.

## Subsequent-project setup

```powershell
node src/cli.mjs connect --target C:\work\demo --knowledge-source C:\AI-SKILLS-PUBLIC-CANDIDATE --confirm
```

Existing sibling knowledge files are preserved.

When the knowledge source is this AI-SKILLS repository, the installer validates each required/optional file against the public distribution manifest and copies only those files. Candidate Agent Skills, owner-review items, private audit artifacts, and local runtime state are excluded. Generic sources without AI-SKILLS release metadata retain the generic copy behavior, with runtime/cache directories always excluded.

Distribution entries declare an `integrity_mode`. The generator classifies `.md`, `.json`, `.mjs`, and `.yml` files, `LICENSE`, `.gitignore`, and extensionless files under `project-bootstrap/templates/gitignore/` as UTF-8 text. Text is hashed and sized after CRLF-to-LF canonicalization, so Git checkouts using LF or Windows `core.autocrlf=true` validate identically. Every other file type is classified as binary and checked against exact raw bytes. The installer requires a recognized mode from each distributed manifest entry; missing modes, missing files, size mismatches, and hash mismatches fail installation. Text validation does not ignore content changes.

## Agent discovery and verification

```powershell
node src/cli.mjs discover
node src/cli.mjs verify
```

Discovery is evidence of command/configuration presence. Verification only reports that a resolved command passed a harmless version probe. Repository guidance files do not prove live agent behavior.

## Persistent local engineering brain

Use the status command as a read-only first-run check; it reports index availability without creating brain state:

```powershell
npm run brain -- status
```

```powershell
node src/cli.mjs brain status --knowledge-root C:\AI-SKILLS-PUBLIC-CANDIDATE
node src/cli.mjs brain rebuild --knowledge-root C:\AI-SKILLS-PUBLIC-CANDIDATE
node src/cli.mjs brain index --knowledge-root C:\AI-SKILLS-PUBLIC-CANDIDATE --embedding-model nomic-embed-text:latest
node src/cli.mjs brain search "authentication security testing" --knowledge-root C:\AI-SKILLS-PUBLIC-CANDIDATE --limit 3 --embedding-model nomic-embed-text:latest
node src/cli.mjs brain benchmark "authentication security testing" --knowledge-root C:\AI-SKILLS-PUBLIC-CANDIDATE
node src/cli.mjs brain index --knowledge-root C:\AI-SKILLS-PUBLIC-CANDIDATE --ollama-model qwen3:4b
```

The brain stores the node index, graph, source-bound chunk embeddings, and retrieval provenance under `.ai-skills-brain/`. Embedding and summary models must already be installed in Ollama; no command downloads a model. If the embedding model is unavailable, indexing records that outcome and search falls back to lexical/graph retrieval. The MCP `brain_search` flow performs local task analysis, hybrid retrieval, bounded context summarization, and source-hash validation. Generated summaries are labeled unverified and always returned with canonical source paths and hashes. Project context is used only as a local query signal and is not copied into the shared knowledge index or raw retrieval logs.

Setup may also write `.ai-skills/ollama-status.json` in the target project when Ollama is detected and the file does not exist. It can contain the local executable path, endpoint, version, and installed model names. Review it before sharing or committing the target project.

### Ollama commands

```powershell
npm run ollama -- status
npm run ollama -- models
npm run ollama -- doctor
npm run ollama -- test --model <installed-model>
```

The adapter defaults to `http://127.0.0.1:11434`, rejects non-loopback HTTP endpoints, disables redirects, bounds response bodies to 8 MiB, and applies request timeouts. These commands contact an already-running local API; they do not install Ollama, download models, or change global Ollama configuration. `test` sends a fixed prompt to the named installed model. Model output is untrusted and should not be treated as verified content.

## Guarded synchronization

```powershell
node src/cli.mjs sync-plan --source C:\project\AI-SKILLS --target C:\central-ai-skills --candidates 01-universal-skills/example.md
node src/cli.mjs sync-apply --source C:\project\AI-SKILLS --target C:\central-ai-skills --candidates 01-universal-skills/example.md --authorize
node src/cli.mjs sync-rollback --target C:\central-ai-skills --commit <sha> --authorize
node src/cli.mjs sync-push --target C:\central-ai-skills --remote origin --branch main --authorize
node src/cli.mjs sync-verify --target C:\central-ai-skills --commit <sha>
```

Synchronization is disabled without `--authorize`, accepts only canonical Markdown paths, rejects credential/private-data patterns, preserves existing files until approval, and supports Git commit and rollback operations as explicit actions.

`sync-plan` is review-only. `sync-apply --authorize` writes selected files; adding `--commit` also creates a local Git commit. `sync-rollback --authorize` creates a revert for the selected commit. `sync-push --authorize` pushes a selected branch to the named remote. Inspect the target, staged paths, commit, remote, and branch before approving each operation. `sync-verify` checks the requested commit without pushing.
