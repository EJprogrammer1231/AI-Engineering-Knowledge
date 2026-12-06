# M21 Release Scope Reconciliation

## Result

**PASS_WITH_LIMITATIONS** — the M19 242-path included scope and M20 107-path exclusion baseline reconcile; M21 adds six internal reports to the exclusion set.

## Counts

| Boundary | Count | Result |
|---|---:|---|
| Owner-approved included distribution | 242 | Unchanged |
| M19 historical exclusions | 101 | Unchanged and excluded |
| M20 internal report exclusions | 6 | Unchanged and excluded |
| M20 current exclusions | 107 | Baseline unchanged |
| M21 reports added internally | 6 | Excluded |
| Refreshed current exclusion set | 113 | 107 baseline + 6 M21 reports |
| Exact M20 changed included paths | 116 | Reconciled |

## Boundaries

- All M16-M20 reports remain internal.
- All M21 reports are internal and must not be staged.
- `read-only-change-review` remains excluded, proposed, and unapproved.
- Four researched skills retain the owner-confirmed original-content/provenance boundary; no independent legal clearance is claimed.
- The 28 approved Codex-only file paths remain scoped to the five approved skill identities.
- No MOPA materials or MOPA dependencies are present in the included inventory.
- No credentials, private keys, local runtime state, or production trust material are included in the 242-path public inventory.

## Bounded included-payload scan

- Included inventory entries scanned: 242.
- MOPA text matches: 14.
- Private-key block matches: 0.
- Common live-token pattern matches: 0.

This is a bounded evidence-preservation scan, not a complete secrets or legal audit.
