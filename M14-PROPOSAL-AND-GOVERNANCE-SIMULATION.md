# M14 - Proposal and Governance Simulation

## Proposal

`prepareSkillProposal()` creates a separate proposal object and portable SKILL.md content. It sets lifecycle and approval state to proposed and does not create or alter canonical files.

## Validation

The proposal validator checks:

- Frontmatter structure and instructions
- Secret-like material
- Suspicious shell/network execution
- Provenance
- Proposed, unapproved lifecycle state
- Duplicate IDs and exact similar-purpose definitions
- Content and metadata hash consistency

## Governance simulation

`simulateOwnerApproval()` creates only an explicitly labeled `NON_PRODUCTION` in-memory record. It binds:

- Exact skill ID
- Exact semantic version
- Exact content hash
- Exact metadata hash
- Simulated owner identity
- Simulated authorization reference

The validator rejects altered content, metadata, ID, or version substitutions. No real approval state was created.
