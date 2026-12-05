# M15 - End-to-End Acceptance Report

## Acceptance status

**PARTIAL / BLOCKED**

Safe implementation and controlled workflow validation proceed, but live GitHub Copilot discovery and invocation are unavailable and remain unverified.

## Test environment

- VS Code `1.149.0`
- Commit `fd90a6deb021003d28f232fd2199a70348aa3d28`
- Architecture `x64`
- No GitHub Copilot extension/build identified

## Exact commands

```powershell
code --version
code --list-extensions --show-versions
node --test skill-engine/test/m15-lifecycle.test.mjs
node --test skill-engine/test/m14-lifecycle.test.mjs
node --test skill-engine/test/*.test.mjs
npm test
npm run check
npm run validate
npm run integrity
```

## Observed test results

- M15 focused lifecycle tests: 5/5 passed.
- Complete skill-engine suite: 87/87 passed.
- `npm test`: passed.
- `npm run check`: passed.
- `npm run validate`: knowledge validation and Agent Skill discovery validation passed; release-integrity check then reported a mismatch for `08-governance/changelog.md`.
- `npm run integrity`: blocked before writing by a pre-existing unclassified file `05-project-context/projects/m10-windows-provider-prototype/README.md`.
- Windows-only project-bootstrap symlink tests: 11 platform skips in `npm test`; skipped cases are not passing coverage.

The changelog and M15 report additions are valid repository work, but their release inventory entries were not regenerated because the integrity generator stopped on the pre-existing unclassified file.

## Protected state

The five approved Codex-only skill SHA-256 hashes and the approval record hash were rechecked and matched the pre-M15 values. No production governance record or privileged operation was created.

The prior isolated package content hash for `read-only-change-review` remained `c2a98971daf9ce7ce25032a3e01a86f08b4cd53881c7c529755f962d7d505b2a` in existing M14 evidence. M15 did not place or install a live Copilot package.

## Milestone 15 requirements

| Area | Result |
|---|---|
| Environment audit | Complete; Copilot unavailable |
| Isolated package workflow | Implemented and tested locally; no live host |
| Host discovery/invocation | Blocked and unverified |
| Duplicate/conflict behavior | Local engine behavior tested; live host behavior unverified |
| Real development example | Read-only generic pattern identified; synthetic candidate used |
| Proposal validation | Passed focused M15 tests |
| Version update planning | Same-version, tampering, and downgrade guards passed |
| Project isolation | Synthetic/proposal-only fixtures; no private detail copied |
| Production governance | Not enabled |

## Production security

Production security remains **HOLD** regardless of M15.
