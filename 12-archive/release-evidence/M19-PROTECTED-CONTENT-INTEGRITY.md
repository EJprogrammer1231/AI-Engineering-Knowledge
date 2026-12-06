# M19 Protected Content Integrity

## Method and limitations

Compared the current SHA-256 of each protected file against the M17 baseline reproduced in [M18-PROTECTED-CONTENT-INTEGRITY.md](./M18-PROTECTED-CONTENT-INTEGRITY.md). This is byte identity only, not a signature, independent owner authentication, or legal clearance.

## Five approved skills and approval record

| Path | M17 baseline SHA-256 | Current SHA-256 | Result |
|---|---|---|---|
| `.agents/skills/project-evidence-documentation/SKILL.md` | `39ce17fc81ab39a8cbe3f99083b791d62cdab25700a1883d50aa0cb5db97f9d0` | `39ce17fc81ab39a8cbe3f99083b791d62cdab25700a1883d50aa0cb5db97f9d0` | MATCH |
| `.agents/skills/web-color-system/SKILL.md` | `47798adc088bd9254b6fbabcd2a3ab1d3c7e8eb8a400dade13adffada23ba78c` | `47798adc088bd9254b6fbabcd2a3ab1d3c7e8eb8a400dade13adffada23ba78c` | MATCH |
| `.agents/skills/web-content-clarity/SKILL.md` | `8be92a31a5800e7a617e5b72f6ec65b2f2c4fd9f33f0f5460d4fd5715abb93b2` | `8be92a31a5800e7a617e5b72f6ec65b2f2c4fd9f33f0f5460d4fd5715abb93b2` | MATCH |
| `.agents/skills/web-responsive-design/SKILL.md` | `795023e9924777dad0d0916cc13fc7d08a8cea501338e210111e04a27511ac29` | `795023e9924777dad0d0916cc13fc7d08a8cea501338e210111e04a27511ac29` | MATCH |
| `.agents/skills/web-typography/SKILL.md` | `52f3943a72f0c5fcfad734cf0b3dc317c0cc9abc0a0d4c4af3cfd4d45278c520` | `52f3943a72f0c5fcfad734cf0b3dc317c0cc9abc0a0d4c4af3cfd4d45278c520` | MATCH |
| `06-audit/APPROVED-CODEX-SKILLS-20261206.json` | `480e10417fc75dffaa96428f898642de4149faa5a3bc72212b2ffbd091553071` | `480e10417fc75dffaa96428f898642de4149faa5a3bc72212b2ffbd091553071` | MATCH |

Result: all five approved skill instruction files and the approval record match their M17 SHA-256 baseline. Their Codex-compatible-only host scope is unchanged. The four researched skills remain included only under the owner declaration summarized in the M19 public payload report; approval status does not establish third-party rights.

## Proposed/unapproved skill and other boundaries

- `read-only-change-review` remains lifecycle `proposed`, approval `proposed`, scope `none`; both source files are excluded from the public payload.
- `responsive-overflow-evidence-review` is not present as a canonical proposed skill or public inventory entry; no promotion occurred.
- The public inventory contains 0 `EXCLUDE_MOPA` entries and the root lockfile declares no MOPA dependency.
- No production key, private trust root, or production trust state is in the public payload. Production security remains **HOLD**.
- The release inventory includes no local session state, runtime database/index, embeddings, downloaded models, `node_modules`, or build output.

## Validation

The M19 public snapshot contained 242 payload files and passed `npm run integrity -- --check`; the integrity inventory verified 241 file hashes/sizes. A bounded high-confidence credential scan found zero matching private-key or common live-token formats in the included payload. This bounded scan is not a comprehensive secret, privacy, security, or legal audit.
