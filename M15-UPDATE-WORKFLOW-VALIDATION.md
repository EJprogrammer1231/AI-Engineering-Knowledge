# M15 - Update Workflow Validation

## Prepared version

The proposed skill is prepared only at version `0.1.0`. Version `0.2.0` was modeled as an update-plan case, not written or distributed.

## Rejected transitions

Focused M15 tests cover:

- Downgrade: previous `0.1.0`, next `0.0.9`.
- Same-version modified content.
- Tampered metadata.
- Identical version.
- Target-agent compatibility remains separate from the update hash checks.

## Preserved protections

The update lifecycle is non-writing and requires explicit approval for release behavior. It does not execute a downgrade, update, rollback, or Copilot installation.

## Copilot compatibility

The candidate remains `copilot: not_tested` in its proposal metadata. Live compatibility could not be revalidated in this environment.

