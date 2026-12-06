# M23 Version Reconciliation

## Candidate-facing changes

- `package.json`: `1.2.1`
- `package-lock.json`: root and workspace package metadata `1.2.1`
- `MANIFEST.json`: `1.2.1`
- `README.md`: identifies the worktree as the unreleased v1.2.1 candidate
- `08-governance/changelog.md`: additive v1.2.1 entry
- `ROADMAP.md`: additive M23 v1.2.1 implementation milestone

## Preserved historical references

- The existing published `v1.2.0` release remains referenced in the changelog and manifest as published history.
- Historical M16-M22 reports remain internal and unchanged as historical evidence.
- No unbounded replacement of `1.2.0` or `v1.2.0` was performed.

## Status

Workspace package manifests and the root lockfile remain structurally consistent. Final package validation will be confirmed by clean-clone `npm ci` and aggregate checks.
