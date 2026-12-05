# M15 - Skill Proposal Validation

## Lifecycle result

The synthetic candidate was discovered and prepared as a proposal only. It was not copied into `skill-library/skills/`, promoted, approved, released, or installed.

Focused test: `node --test skill-engine/test/m15-lifecycle.test.mjs`

## Validation coverage

The M15 test verifies valid frontmatter and proposal structure, a distinctive synthetic verification phrase, proposed/unapproved state, duplicate ID rejection, temporary distribution dry-run identity and hashes, same-version modified-content rejection, tampered-metadata rejection, and downgrade rejection.

## Duplicate and conflict behavior

The proposal validator rejects an existing skill with the same ID and an exact similar-purpose conflict. This is deterministic local validation, not a claim that the host resolved duplicates or competing instructions.

## Security and provenance

The fixture contains no credential-like material or unsafe execution instructions. Provenance is identified as repository-authored synthetic content. Static validation is not a runtime security review.

