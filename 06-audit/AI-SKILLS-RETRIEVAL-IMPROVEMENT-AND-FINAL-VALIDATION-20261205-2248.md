# AI-SKILLS Retrieval Improvement and Final Validation

Validation date: 2026-12-05

Overall status: `PARTIAL_PASS`

## 1. Original baseline

The supplied retrieval benchmark baseline is:

| Metric | Baseline |
|---|---:|
| Precision@5 | 0.14 |
| Recall@5 | 0.45 |
| MRR | 0.4283 |
| Irrelevant result rate | 0.86 |
| Duplicate rate | 0 |
| Stale-source count | 0 |
| Mean context size | 4,927.4 characters |
| Mean latency | 33.7 ms |

The prior audit reports that these values came from a 10-query benchmark. Its category table names JavaScript monetary calculations, React component state, Express API validation, database transactions, authentication security, unit testing, responsive UI, Universal Installer behavior, MCP integration, and an unrelated control. It does not contain the exact query texts or expected-path labels.

The referenced benchmark script was session-only and is not present at its recorded path. The historical session file record exists, but the file itself cannot be read. The earlier audit also notes that monetary and installer ground truth was incomplete. Therefore, the original labeled benchmark cannot be reproduced from the candidate workspace.

## 2. Retrieval diagnosis

### Corpus coverage

- The canonical knowledge corpus does not contain a dedicated JavaScript monetary-arithmetic guide. A search of the canonical knowledge directories found payment-specific advice in `02-specialized-skills/security-engineering.md` to validate amount and currency server-side, plus general JavaScript validation and testing guidance.
- The prior audit independently records that no relevant canonical source was available for its monetary-calculation case and that Universal Installer behavior lacked a dedicated canonical source.
- The indexed roots in `universal-installer/src/knowledge-brain.mjs` intentionally include approved knowledge roots, not the Universal Installer implementation directory. This keeps project implementation files out of the reusable knowledge corpus.
- These are corpus coverage limits; ranking changes cannot create missing source-backed engineering guidance.

### Retrieval implementation

- During indexing, each node's lexical `terms` are derived from its title, headings, and `excerpt(content, 1500)`. `excerpt` selects the first non-heading paragraph. Full source text is separately stored in chunks for semantic retrieval.
- Before this change, direct and graph-candidate lexical scoring only used the node's introductory `terms`; a relevant phrase appearing only in a later chunk could not contribute lexical evidence.
- This is a concrete coverage defect supported by the implementation and a regression fixture. It does not by itself establish the cause or size of the aggregate precision/recall baseline.
- Lexical weights, semantic weights, relevance thresholds, graph edge generation, graph expansion limits, chunk boundaries, and summary handling were not changed. The previous benchmark does not provide sufficient query labels to attribute its low precision specifically to any of these.
- The live search returned no graph-related results for the tested task. This is one query only and does not establish aggregate graph quality.

### Evaluation inputs

- The exact benchmark queries and expected-path labels are not available. Reconstructing or revising labels would violate the requirement to rerun the identical benchmark without manipulating ground truth.
- The prior report's category summary is insufficient to calculate precision, recall, MRR, or per-category metrics.

## 3. Root causes and supporting evidence

1. **Confirmed lexical coverage defect:** lexical document terms omit most body content even though the full content is available in indexed chunks. A query whose distinctive terms occur after the introductory paragraph could not match lexically.
2. **Confirmed corpus coverage gap:** the scanned canonical sources do not provide dedicated JavaScript safe-money calculation guidance. The existing payment note is narrower and should not be generalized into such guidance.
3. **Confirmed benchmark reproducibility gap:** the exact prompts and relevance labels are absent from the workspace. The reported aggregate scores cannot be re-created or compared responsibly.
4. **Not established:** poor hybrid score weighting, semantic false positives, graph noise, duplicate/overlapping chunks, ranking normalization, query interpretation, or stale metadata as aggregate root causes. No evidence-supported adjustment to these was made.

## 4. Implemented changes

- Updated `universal-installer/src/knowledge-brain.mjs` to build an ephemeral lexical term set from each node's existing terms plus tokens from its indexed chunks. Direct results and graph candidates now use that expanded lexical set.
- This reuses the already indexed, source-hash-validated chunks. It does not change persistent index schema, graph edge generation, score weights, thresholds, or response format.
- Added a regression test in `universal-installer/test/knowledge-brain.test.mjs`: distinctive terms in a later body paragraph must retrieve that source with a lexical score of 1.
- The test would not pass with the previous introductory-excerpt-only lexical terms.
- No dependencies, canonical knowledge, model files, global configuration, or project-private content were added or changed.

## 5. Benchmark comparison

The exact baseline dataset was unavailable, so no valid post-change aggregate benchmark or category-level score was computed.

| Metric | Baseline | After change |
|---|---:|---|
| Precision@5 | 0.14 | Not measured; labeled dataset unavailable |
| Recall@5 | 0.45 | Not measured; labeled dataset unavailable |
| MRR | 0.4283 | Not measured; labeled dataset unavailable |
| Irrelevant result rate | 0.86 | Not measured; labeled dataset unavailable |
| Duplicate rate | 0 | No aggregate rate measured |
| Stale-source count | 0 | 0 in live `brain_status` |
| Mean context size | 4,927.4 characters | No comparable aggregate |
| Maximum context size | Not reported | No comparable aggregate |
| Mean latency | 33.7 ms | No comparable aggregate |

The focused regression test demonstrates the specific body-text retrieval behavior now works; it is not a substitute for the labeled benchmark and does not prove that aggregate Precision@5 improved.

### Live one-query spot check

The actual MCP search for “Find source-backed engineering guidance for JavaScript safe monetary calculations, input validation, and automated testing.” returned three unique sources and no related graph results. The source-backed retrieval context was 1,945 characters (estimated 487 tokens); the separately generated, unverified context was 822 characters (estimated 206 tokens). This single query is not comparable to the prior benchmark mean.

Observed timings for that MCP call were: retrieval 890 ms, semantic embedding 850 ms, task analysis 2,397 ms, and summary generation 851 ms. These include different stages from the prior 33.7 ms benchmark latency and are not an after-benchmark mean.

The ten categories listed in the prior report cannot be rescored by category because their exact query strings and expected-path labels are unavailable.

## 6. Test and regression results

| Check | Result |
|---|---|
| `npm test` in `universal-installer` | 41 passed, 0 failed, 0 skipped; includes the new lexical coverage test, Local Brain, and Ollama adapter tests |
| `npm run check` in `universal-installer` | Passed |
| `npm test` in `knowledge-updater` | 34 passed, 0 failed, 0 skipped |
| `npm run validate` in `knowledge-updater` | Failed on the same three broken links in the pre-existing `06-audit/AI-SKILLS-AUDIT-20261205-080004.md` |
| `npm test` in `intelligence-engine` | 5 passed, 0 failed, 0 skipped |
| `npm run check` in `intelligence-engine` | Passed |
| `npm test` in `project-bootstrap` | 129 passed, 0 failed, 11 skipped |
| `npm run check` in `project-bootstrap` | Passed |
| `node scripts/validate-knowledge.mjs` | Failed on the same three pre-existing broken links; that report was not modified |
| `git diff --check` | Passed |
| Actual Copilot Agent MCP `brain_status` and `brain_search` calls | Both succeeded; details below |

Project Bootstrap's 11 skips are platform-dependent symlink or permission cases unavailable under the current Windows account/filesystem. The three validator errors are absolute local-path links in the earlier audit report to `universal-installer/test/setup.test.mjs`, `universal-installer/src/setup.mjs`, and the audit report itself. They are outside this change and were left untouched.

Regression coverage also passed for source SHA-256 provenance, source-change detection and rebuild, malformed and oversized model output, malicious summary rejection, sensitive-task filtering, bounded retries, context bounds, and lexical fallback when Ollama is unavailable.

## 7. Copilot integration evidence

The actual Copilot Agent session exposed and successfully invoked the AI-SKILLS MCP tools:

- `brain_status`: installed index reported 78 nodes, 623 graph edges, 222 chunks, 222 embeddings, model `nomic-embed-text:latest`, no stale sources, and no processing in progress.
- `brain_search`: completed with lexical and semantic retrieval; semantic retrieval was ready; source validation was valid for 3 checked sources, with no stale recovery.
- Task analysis was performed by local Ollama model `qwen3:4b`. The search returned source-backed context and provenance.

Returned canonical paths and SHA-256:

| Canonical source | SHA-256 |
|---|---|
| `03-technology-adapters/javascript/javascript.md` | `b7fc0e7f2fc71419d90ac5c35b22969b9c9882f84aa7293b41d533cb127cf82a` |
| `02-specialized-skills/security-engineering.md` | `10e63b1817989ea6b40a1521fc919cbe592726b409071d88d3e66e5e36fa375a` |
| `00-core/skill-selection-and-routing.md` | `a6dea091ae53d5fcfe6b7c3e29bb27b95fbd614a958323b9f55122e099a849b5` |

The returned set did not include `02-specialized-skills/testing-and-verification.md`, despite the query asking for automated testing. This is an observed relevance limitation, not evidence that the source is missing from the corpus.

Ollama usage is distinct from retrieved-context estimates: task analysis reported 92 prompt and 32 output tokens; summary generation reported 1,136 prompt and 72 output tokens; semantic embedding reported prompt-evaluation count 30. Retrieved-context token counts above are character-based estimates. Actual Copilot cloud token usage was not available.

The generated summary suggested using `decimal.js`, but it was explicitly labeled `ollama-generated-unverified`. That suggestion is not supported by the retrieved canonical source excerpts and is not treated as authoritative guidance.

This verifies the current workspace's live MCP tool invocation. It does not verify a clean install, a downstream user's host, or a separately installed MCP server after restart.

## 8. Security and privacy findings

- No private project context, `.env` values, credentials, or customer data were supplied to the brain search or shared knowledge.
- Sensitive-task filtering, malicious-summary rejection, response-size bounds, and one-retry limits passed existing Local Brain tests.
- Source paths and hashes were validated; live search reported `sourceValidation.valid: true`.
- Existing MCP retrieval logging was appended by the required live tool invocation. The ignored `.ai-skills-brain/retrievals.jsonl` records hashes and retrieval metadata rather than raw query text; previous entries were preserved.
- No MOPA materials or dependencies, package dependencies, models, or global settings were introduced or changed.
- No commit, push, publish, reset, clean, or remote GitHub operation was performed.

## 9. Remaining limitations

- Aggregate before/after metrics and per-category scores remain unverified until the exact benchmark prompts and relevance labels are restored.
- The body-text lexical fix has focused regression evidence, not aggregate benchmark evidence.
- The corpus still lacks dedicated source-backed JavaScript monetary-calculation guidance; no unsupported guidance was added.
- The live search missed the dedicated testing source for the spot-check query.
- The repository knowledge validator remains blocked by three pre-existing broken links in an earlier audit report.
- Fresh-install and downstream-user MCP behavior were not verified.
- The actual Copilot cloud token count remains unavailable.

## 10. Changed and newly created files

Files changed by this validation:

- `universal-installer/src/knowledge-brain.mjs` — lexical retrieval now considers indexed body chunks.
- `universal-installer/test/knowledge-brain.test.mjs` — regression for terms appearing after the introduction.
- `06-audit/AI-SKILLS-RETRIEVAL-IMPROVEMENT-AND-FINAL-VALIDATION-20261205-2248.md` — this report.

The first two files were already untracked in the initial worktree; they remain untracked. Numerous other modified and untracked files were present at the initial inspection and were preserved. The ignored retrieval log noted above was appended by the live MCP calls.

## 11. Final recommendation

Milestone status: `PARTIAL_PASS`.

The focused lexical-coverage defect is fixed and covered by passing regression tests. Core component suites, syntax checks, source validation in the live MCP call, and actual Copilot-session MCP invocation passed. Retrieval quality has not been shown to improve on the supplied aggregate benchmark because its exact prompts and labels are unavailable; the live one-query result still missed testing-specific guidance.

Do not treat this candidate as ready for GitHub synchronization or publishing review. First restore and owner-verify the exact benchmark inputs, rerun the unchanged labeled benchmark, assess the new results without changing labels, and address documented corpus gaps through approved source-backed guidance. No publishing action was taken.
