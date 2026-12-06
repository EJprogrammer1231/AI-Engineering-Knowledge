# M19 Public Payload Validation

## Exact payload

| Check | Observed result |
|---|---|
| Classification inventory | 343 regular candidate files |
| Included public payload paths | 242: 174 required, 40 optional, 28 approved Codex-only |
| Excluded paths | 101: 53 private/runtime, 0 sensitive, 0 MOPA, 16 unrelated/unapproved, 32 owner-review |
| Release inventory | 241 files with verified SHA-256 and size; the integrity manifest is intentionally not self-hashed |
| Proposed skill | Both files absent from release inventory and approved host-discovery locations; owner decision applied |
| Researched skills | All four owner-confirmed researched skills remain present under the existing approved Codex-only scope |
| MOPA | Zero MOPA-classified files and zero MOPA dependencies |
| Safety scan | Zero high-confidence private-key and common live-token pattern matches; bounded scan only |
| Generated/runtime material | No node_modules, build output, runtime database, local index, embeddings, or downloaded model file in the included path set |

## Isolated public snapshot verification

The exact 242-file payload, including the root integrity inventory, was copied into a temporary directory. It was an isolated copy of the dirty candidate payload, not a Git clone. Install commands were offline and used `--ignore-scripts`; no lifecycle scripts or network downloads ran.

| Command | Result |
|---|---|
| `npm install --offline --ignore-scripts --no-audit` | PASS; six packages added (five linked workspaces and the one external dependency) |
| `npm ci --offline --ignore-scripts --no-audit` | PASS; six packages added from the root lockfile |
| `npm test` | PASS; 298 passed, 11 skipped, 0 failed (309 total) |
| `npm run check` | PASS |
| `npm run validate` | PASS; 34 indexed references, 144 Markdown files, 7 classified skills, 5 Codex-only skills, 0 Copilot skill paths |
| `npm run integrity -- --check` | PASS; 241 included-file hashes and sizes verified |

The temporary snapshot was removed after validation. The commands did not install VS Code, Copilot, Ollama, model weights, embeddings, or any other external application.

## Public safety and provenance boundary

The public inventory excludes all 32 owner-review files, including M16-M19 reports; all 53 private/runtime files; and all 16 unrelated/unapproved paths. It contains no MOPA materials/dependencies or local runtime state.

## Rights and provenance findings

The owner confirmed that the four researched skills contain original repository-authored instructions and research observations only; no upstream protected prose, code, scripts, fonts, assets, palettes, datasets, or other third-party materials were redistributed. The owner also confirmed authority to license original repository content under MIT. This is an owner declaration, not independent legal clearance.

| Exact path | Content/dependency concern and evidence | Applicable license/provenance evidence | Unknowns | Recommended owner action |
|---|---|---|---|---|
| `.agents/skills/web-color-system/SOURCES.md` | M18 records research observations from four upstream repositories. Owner now declares the skill contains original instructions/research only and redistributes no upstream protected material. | M18 recorded MIT for UI/UX Pro Max, AntJanus, and Design Skills; rsodre skill metadata reported MIT while the inspected root had no license. Root MIT applies only to original owner-authorized repository content. | Individual source datasets/palettes/assets and their terms were not independently reviewed; no upstream material is declared redistributed. | Keep the no-copy boundary; verify each license before adding any third-party palette, dataset, or asset. |
| `.agents/skills/web-content-clarity/SOURCES-AND-ATTRIBUTION.md` | M18 records source observations; owner confirms no upstream passages, examples, code, assets, or datasets were redistributed. | M18 recorded MIT for some sources and no repository license at inspected revisions for `ind4x/ai-agent-skills`, `jaytel0/taste`, and `teaey/openai-skills`. | Independent verification of source license status and reuse rights is incomplete; those upstream materials are not declared included. | Preserve source notes and no-copy boundary; do not reuse any third-party material without individual rights review. |
| `.agents/skills/web-responsive-design/references/SOURCES-AND-ATTRIBUTION.md` | M18 records pinned source revisions; owner confirms no upstream protected prose/code/assets were redistributed. | M18 recorded an MIT license for AsadSumbul/mobile-responsive; MIT metadata but uninspected license bodies for intrinsic-design-skill and interface-compass-skills; and a custom MIT-based license with added restrictions for better-web-ui. | The license bodies/restrictions are not independently rechecked here; no upstream materials are declared redistributed. | Retain attribution/research notes and do not redistribute source material; review any future reuse and restrictions individually. |
| `.agents/skills/web-typography/SOURCES.md` | M18 records two pinned research repositories; owner confirms no upstream protected prose, fonts, assets, or data were redistributed. | M18 recorded Apache-2.0 for simongonzalezdc/web-typography-skill and MIT for nextlevelbuilder/ui-ux-pro-max-skill. Root MIT applies to original owner-authorized content only. | Individual font licenses and any future font-file use are outside the current no-copy declaration. | Verify each font license before future font-file distribution or project bundling. |
| `LICENSE`; `docs/PROVENANCE.md`; original release content | Owner confirmed authority to license original repository-authored content under MIT. | Root repository contains an MIT license; authority statement is owner-provided. | No independent file-by-file authorship or right-to-license verification. | Preserve the owner declaration; do not claim independent legal clearance. |
| `package-lock.json`; `skill-engine/package.json` | `canonicalize@2.1.0` is the sole external runtime dependency, declared by its importing workspace and locked with integrity metadata. | Apache-2.0 is identified in package metadata/lockfile; the installed package's Apache-2.0 license text was observed. | Future dependency changes could alter notices or license terms. | Preserve Apache-2.0 attribution/notices and recheck on dependency upgrades; root MIT does not replace the dependency license. |
| `skill-library/skills/read-only-change-review/SKILL.md`; `skill-library/skills/read-only-change-review/skill.json` | Proposed sample remains internal and unapproved; owner directed exclusion from public payload. | Owner-provided first-party provenance claim; no third-party material is declared in the sample. | No independent authorship review; excluded from public distribution. | Keep proposed/unapproved and excluded unless separately reviewed and explicitly authorized. |

No identified upstream protected material is included under the owner's declaration. Future third-party assets and data require individual rights/license verification. This report is not legal advice or legal clearance. See [M19-PROTECTED-CONTENT-INTEGRITY.md](./M19-PROTECTED-CONTENT-INTEGRITY.md).

## Reproducibility limitation

The tested directory is a temporary payload snapshot made from uncommitted local files. It is not an exact Git clone. Local HEAD remains `4aabad73d690ba00c807f85aa42c94c84e1d4696`, which is the same as the observed local `origin/main` ref; that committed revision lacks the root `package.json`. Clean-clone reproducibility for a future committed candidate remains unverified until owner-authorized commit scope exists.
