# M15 - Real Development Workflow

## Source inspected

Read-only source: `C:\AI-SELF-PROGRESS\PC-BUILDER`

Relevant engineering evidence was limited to the responsive audit report. PC-BUILDER source, configuration, dependencies, environment files, Git history, deployment settings, and database records were not modified.

## Sanitized reusable pattern

For responsive web review:

- Compare document width with `documentElement.clientWidth`, not only `innerWidth`.
- Separate page-level overflow from intentional local overflow in tables or dialog regions.
- Exercise narrow, tablet, desktop, and breakpoint-transition widths.
- Test keyboard focus, focus containment/restoration, Escape behavior, scroll regions, and reduced motion.
- Separate browser or automation limitations from reproducible code findings.
- Use mocked data for realistic long labels and values when live backend data cannot be used safely.

This pattern is generic and cross-project applicable. It is not represented as a PC-BUILDER business rule.

## Synthetic fallback

The proposal candidate is:

- ID: `responsive-overflow-evidence-review`
- Version: `0.1.0`
- Purpose: responsive layout defect review using observable viewport evidence
- Verification phrase: `M15-RESPONSIVE-OVERFLOW-PASS`
- Promotion status: proposed and separate from canonical skills

*** Add File: C:\AI-SELF-PROGRESS\AI-SKILLS-PUBLIC-CANDIDATE\M15-SKILL-PROPOSAL-VALIDATION.md
# M15 - Skill Proposal Validation

## Lifecycle result

The synthetic candidate was discovered and prepared as a proposal only. It was not copied into `skill-library/skills/`, not promoted, and not approved.

Focused test: `node --test skill-engine/test/m15-lifecycle.test.mjs`

## Validation coverage

The M15 test verifies:

- Valid frontmatter and proposal structure.
- Distinctive synthetic verification phrase.
- Proposed/unapproved promotion state.
- Duplicate skill-ID rejection.
- Temporary distribution preview identity and hashes.
- Same-version modified-content rejection.
- Tampered-metadata rejection.
- Downgrade rejection.

## Duplicate and conflict behavior

The proposal validator rejects an existing skill with the same ID and an exact similar-purpose conflict. This is deterministic local validation, not a claim that the host resolved duplicates or competing instructions.

## Security and provenance

The fixture contains no credential-like material or unsafe execution instructions. Provenance is identified as repository-authored synthetic content. Static validation is not a runtime security review.

