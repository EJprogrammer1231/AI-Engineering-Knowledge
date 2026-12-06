# M20 Protected Content Verification

## Result

All five previously approved skill instruction files and the approval record match their M17/M19 baseline SHA-256 values. No protected files were edited for M20, no proposed skill was promoted, and no approval scope changed.

## Hash comparison

| Exact path | Expected SHA-256 | Actual SHA-256 | Result |
|---|---|---|---|
| .agents/skills/project-evidence-documentation/SKILL.md | 39ce17fc81ab39a8cbe3f99083b791d62cdab25700a1883d50aa0cb5db97f9d0 | 39ce17fc81ab39a8cbe3f99083b791d62cdab25700a1883d50aa0cb5db97f9d0 | MATCH |
| .agents/skills/web-color-system/SKILL.md | 47798adc088bd9254b6fbabcd2a3ab1d3c7e8eb8a400dade13adffada23ba78c | 47798adc088bd9254b6fbabcd2a3ab1d3c7e8eb8a400dade13adffada23ba78c | MATCH |
| .agents/skills/web-content-clarity/SKILL.md | 8be92a31a5800e7a617e5b72f6ec65b2f2c4fd9f33f0f5460d4fd5715abb93b2 | 8be92a31a5800e7a617e5b72f6ec65b2f2c4fd9f33f0f5460d4fd5715abb93b2 | MATCH |
| .agents/skills/web-responsive-design/SKILL.md | 795023e9924777dad0d0916cc13fc7d08a8cea501338e210111e04a27511ac29 | 795023e9924777dad0d0916cc13fc7d08a8cea501338e210111e04a27511ac29 | MATCH |
| .agents/skills/web-typography/SKILL.md | 52f3943a72f0c5fcfad734cf0b3dc317c0cc9abc0a0d4c4af3cfd4d45278c520 | 52f3943a72f0c5fcfad734cf0b3dc317c0cc9abc0a0d4c4af3cfd4d45278c520 | MATCH |
| 06-audit/APPROVED-CODEX-SKILLS-20261206.json | 480e10417fc75dffaa96428f898642de4149faa5a3bc72212b2ffbd091553071 | 480e10417fc75dffaa96428f898642de4149faa5a3bc72212b2ffbd091553071 | MATCH |

## Scope and distribution checks

- The 28 approved Codex-only file paths still belong to five skill identities: project-evidence-documentation, web-color-system, web-content-clarity, web-responsive-design, web-typography. These are existing scope, not new approvals.
- read-only-change-review retains exactly two excluded paths, both classified EXCLUDE_UNRELATED_OR_UNAPPROVED; it remains proposed and unapproved.
- responsive-overflow-evidence-review was not promoted.
- Existing release inventory has 0 EXCLUDE_MOPA paths; the root lockfile has no MOPA dependency. No MOPA materials are included.
- M19's bounded scan reported no matching private keys or common live-token formats in the included payload; that bounded historical scan is not a comprehensive secret/privacy/legal audit.
- The inventory excludes runtime state, local indexes, embeddings, downloaded models, node_modules and build output from the payload. Production security remains HOLD.

## Verification limitation

Hash matches establish byte identity only, not a signature, legal clearance, or independent owner authentication.
