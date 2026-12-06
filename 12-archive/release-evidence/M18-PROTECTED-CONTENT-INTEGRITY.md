# M18 Protected Content Integrity

## Baseline and method

Compared current SHA-256 values with the values recorded in the M17 `06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json`. The protected skill files and approval record were unchanged at M18 start. This is a byte-for-byte comparison to the available M17 inventory baseline, not a signature or independent approval verification.

## Protected approved skills

| Path | M17 baseline SHA-256 | Current SHA-256 | Result |
|---|---|---|---|
| `.agents/skills/project-evidence-documentation/SKILL.md` | `39ce17fc81ab39a8cbe3f99083b791d62cdab25700a1883d50aa0cb5db97f9d0` | `39ce17fc81ab39a8cbe3f99083b791d62cdab25700a1883d50aa0cb5db97f9d0` | Match |
| `.agents/skills/web-color-system/SKILL.md` | `47798adc088bd9254b6fbabcd2a3ab1d3c7e8eb8a400dade13adffada23ba78c` | `47798adc088bd9254b6fbabcd2a3ab1d3c7e8eb8a400dade13adffada23ba78c` | Match |
| `.agents/skills/web-content-clarity/SKILL.md` | `8be92a31a5800e7a617e5b72f6ec65b2f2c4fd9f33f0f5460d4fd5715abb93b2` | `8be92a31a5800e7a617e5b72f6ec65b2f2c4fd9f33f0f5460d4fd5715abb93b2` | Match |
| `.agents/skills/web-responsive-design/SKILL.md` | `795023e9924777dad0d0916cc13fc7d08a8cea501338e210111e04a27511ac29` | `795023e9924777dad0d0916cc13fc7d08a8cea501338e210111e04a27511ac29` | Match |
| `.agents/skills/web-typography/SKILL.md` | `52f3943a72f0c5fcfad734cf0b3dc317c0cc9abc0a0d4c4af3cfd4d45278c520` | `52f3943a72f0c5fcfad734cf0b3dc317c0cc9abc0a0d4c4af3cfd4d45278c520` | Match |

## Protected approval record

| Path | M17 baseline SHA-256 | Current SHA-256 | Result |
|---|---|---|---|
| `06-audit/APPROVED-CODEX-SKILLS-20261206.json` | `480e10417fc75dffaa96428f898642de4149faa5a3bc72212b2ffbd091553071` | `480e10417fc75dffaa96428f898642de4149faa5a3bc72212b2ffbd091553071` | Match |

The approval record continues to limit all five skills to `CODEX_COMPATIBLE_AGENTS_ONLY`. M18 did not edit the skills, the approval record, or their host scope.

## Proposed skills, MOPA, and production trust

- `read-only-change-review` remains `proposed`, approval `proposed`, scope `none`; it was not promoted or modified. Its owner disposition is open.
- `responsive-overflow-evidence-review` is not present as a canonical skill or M17 distribution entry. Search hits are historical M15 reports and Skill Engine synthetic lifecycle test cases; no proposed skill was promoted by M18.
- The M17 manifest contains zero `EXCLUDE_MOPA` entries. No MOPA package or source path appears in the proposed public file set; references in audit policy text are not MOPA materials.
- No production key, trust root, or production trust state was introduced or changed. Trust schemas and verification code are repository source, not a production trust enrollment or key.

## Limitations

The M17 distribution manifest provides hashes for the protected five skill files and approval record, so a baseline was available and all six comparisons match. Hash equality proves content identity only; it does not independently authenticate the owner or expand approval.
