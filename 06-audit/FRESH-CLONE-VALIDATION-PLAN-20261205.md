# Fresh-Clone Validation Plan

**Date:** 2026-12-05  
**Status:** Executed against a hash-verified manifest-built snapshot; not a clean Git clone.

The candidate worktree is dirty and no release commit exists. To test developer setup without changing Git state, a disposable snapshot was assembled from all `REQUIRED_PUBLIC_DISTRIBUTION` and `OPTIONAL_PUBLIC_DOCUMENTATION` entries after verifying their recorded sizes and SHA-256 values. The observed commands and limitations are recorded in the [distribution validation report](./AI-SKILLS-DISTRIBUTION-VALIDATION-20261205.md).

## Release-tree prerequisites

1. Historical baseline: this plan originally referred to the [Codex-only approval record](https://github.com/EJprogrammer1231/agent-knowledge-engine/blob/41c5137c24fa3613c2dfad396e378cb0e97f2ddb/06-audit/APPROVED-CODEX-SKILLS-20261206.json). The current approval scope is recorded in [APPROVED-AGENT-SKILLS-20261206.json](./APPROVED-AGENT-SKILLS-20261206.json) and the [current distribution manifest](./PUBLIC-DISTRIBUTION-MANIFEST-20261205.json).
2. The original plan's exclusion of Copilot skill paths records the prior state only. The five skills now have approved, byte-identical copies under `.github/skills/`; live host discovery and invocation remain unverified.
3. Exclude all `EXCLUDE_PRIVATE_OR_RUNTIME`, `EXCLUDE_SECRET_OR_SENSITIVE`, `EXCLUDE_MOPA`, and `EXCLUDE_UNRELATED_OR_UNAPPROVED` files.
4. Update `MANIFEST.json` to describe the actual release and required components. Regenerate `RELEASE-INTEGRITY-MANIFEST.json` from the exact selected files, excluding runtime caches and the integrity manifest itself.
5. Before release, repeat this plan against a disposable clone of the exact reviewed release commit/ref. The manifest-built snapshot tested here does not prove that uncommitted content exists in a remote clone.

## Prerequisites and clean-clone checks

- The root manifest declares Node.js >=20 and npm >=9. The tested host used Node.js v24.21.0 and npm 11.19.0. No third-party package dependencies are declared.
- A disposable snapshot was tested on Windows. Test at least Node.js 20 and the current supported LTS before release.
- Confirm ignored `.ai-skills-brain/` and `.knowledge-updater/` runtime state is absent initially and is not included in the public file list.
- Confirm ignored `.ai-skills-brain/` and `.knowledge-updater/` runtime state is absent initially and is not included in the public file list.
- Compare the clean clone's tracked files against the reviewed manifest. Any missing required entry, unapproved candidate, ignored runtime file, or unexpected file blocks the release.

## Package and repository validation

Run from the repository root:

```text
npm install
npm run setup
npm ls --workspaces --depth=0
npm run validate
npm test
npm run search -- "input validation security"
```

Observed in the manifest-built snapshot: both install commands succeeded with zero external dependencies; all four workspaces linked; knowledge, syntax, and integrity validation passed; root search returned canonical knowledge; tests reported 210 passed, 11 platform-dependent skips, and 0 failures. Project Bootstrap's skips cover symlink and filesystem-permission behaviors unavailable on this Windows host. Its dedicated `init-git.test.mjs` remains withheld, so do not claim complete dedicated coverage.

The `07-evaluation/real-agent-knowledge-delivery/` arms currently contain the same TODO implementation and fail their six tests. They are not a release test gate; either exclude them or resolve their owner-review status and make their intended control/acceptance behavior explicit before attempting to use them as reproducibility evidence.

## Retrieval benchmark reproducibility

Run `node 07-evaluation/retrieval-benchmark-v1/run.mjs` only in a disposable copy because it writes benchmark output. Confirm the dataset version, canonical source hashes, corpus snapshot, configuration, ranking results, and context sizes match the committed benchmark artifacts. Treat latency as variable. Do not compare the new baseline with unrecovered historical inputs.

## MCP and local-model integration

1. From the manifest-built snapshot root, parse `.mcp.json`, launch its relative stdio command, initialize MCP, and call `tools/list`.
2. Observed: the server started, exposed exactly `search_knowledge`, `brain_search`, and `brain_status`, and returned a successful read-only `search_knowledge` response with canonical source paths.
3. Do not invoke knowledge capture or rollback during this smoke test. The default configuration omits these tools; server write tools require separate process-level opt-in.
4. No model was downloaded and no Ollama setup was performed. Root lexical search and MCP read search worked without it.
5. Actual VS Code Copilot discovery from a clean Git clone was not verified. Configuration and direct stdio success do not establish host discovery. Treat Copilot and other agent hosts as unverified until separately exercised on the approved release ref.

## Completion criteria

- All required files and imports are present; no external dependency is missing.
- Root knowledge validation and every included package test/check pass.
- Benchmark v1 was rerun on the candidate corpus snapshot; source hashes, per-category results, and remaining coverage gap are recorded in the validation report and generated results artifact. This is not comparable to the unrecoverable historical labels.
- Direct stdio MCP read-only checks pass; host discovery from a clean Git clone remains unverified.
- No local paths, private/session data, runtime indexes, credentials, or excluded files appear in the distribution.
- A final `git status --short` in the disposable clone shows only expected benchmark output (if any); discard the disposable clone after recording results.

The manifest-built snapshot validation is complete, but this plan is not a release approval. Record any later clean-ref, host-discovery, and supported-Node-version checks in the dated audit report before describing the public developer distribution as release-ready.
