# M16 - Distribution Inventory

## Baseline

- Local and remote `main` HEAD: `4aabad73d690ba00c807f85aa42c94c84e1d4696`
- Remote: `https://github.com/EJprogrammer1231/AI-Engineering-Knowledge.git`
- Remote default branch observed: `main`
- Local branch: `main`
- `git ls-remote origin main` and local HEAD matched exactly.

## Complete worktree inventory

After M16 integrity regeneration:

- Public manifest regular-file count: `318`
- Required public distribution: `175`
- Optional public documentation: `48`
- Approved Codex-only Agent Skill files: `28`
- Excluded private/runtime: `53`
- Excluded unrelated/unapproved: `14`
- Secret/sensitive: `0`
- MOPA: `0`
- Owner review: `0`
- Release integrity files: `250`

## Components

| Component | Status | Evidence |
|---|---|---|
| Canonical Markdown knowledge | Present and complete in dirty candidate | 193 Markdown files validated |
| Approved baseline and Codex-only skills | Present; Codex-only scope unchanged | 7 skills classified; 5 Codex-only |
| Universal Skills Engine / skill-engine | Present and complete enough for tests | 88 skill-engine tests passed |
| Knowledge Updater | Present and complete | 34 workspace tests passed |
| Universal Installer | Present and complete | 42 workspace tests passed |
| Project Bootstrap | Present; Windows limitations remain | 129/140 tests passed, 11 skips |
| Intelligence Engine | Present | 5 workspace tests passed |
| Governance schemas and lifecycle | Present; non-production | Production governance remains disabled |
| Copilot/Codex adapter architecture | Present; live behavior unverified | No live host evidence |
| Developer onboarding | Present in dirty candidate | Root package manifests are uncommitted |
| Clean-clone release tree | BLOCKED | Exact remote/local HEAD lacks root package manifests |

