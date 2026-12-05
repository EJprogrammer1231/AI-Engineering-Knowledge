# M14 - Implementation Gaps

## Remaining gaps

- Actual Copilot discovery and invocation requires an installed, identifiable Copilot build and isolated VS Code session.
- Codex live validation remains unavailable.
- Claude live validation remains out of scope.
- No real owner approval or cryptographic trust root exists.
- Proposal discovery is API/helper-based; no autonomous ingest or promotion workflow was enabled.
- Similar-purpose detection is exact-purpose comparison, not semantic similarity analysis.
- Static security scanning is a negative guard, not a security certification.
- Interrupted update/rollback preparation is represented as no-write planning and test fixtures, not durable transaction recovery.
- Production package installation and automatic update checks remain disabled.
- Human review is required for uncertain duplicates, conflicts, provenance, and host compatibility.

## Recommended M15 scope

M15 should add a CLI facade and inspectable fixtures for proposal, update, and rollback plans; strengthen human-review reports; add semantic-equivalence checks only after precise thresholds are approved; and attempt live Copilot validation when a Copilot build is available.
