# M14 - Skill Discovery Validation

## Existing inventory

The existing inventory was read-only and distinguishes canonical metadata, SKILL.md, provenance, approval, discovery roots, duplicate IDs, conflicting definitions, and host-overlap concerns.

## M14 discovery candidate

- Candidate ID: `evidence-first-review`
- Title: Evidence-first review
- Purpose: Review supplied engineering changes using only observable evidence.
- Source: Synthetic M14 repository-authored fixture
- Provenance: Synthetic fixture; no external or private source
- Target: Copilot proposal only
- Status: `discovered`, then `proposed`; never canonical

The candidate captures reusable review discipline, but no project-specific rule was promoted.

## Duplicate and conflict behavior

The validator can flag exact ID duplicates and exact similar-purpose matches. It also uses existing inventory duplicate/conflicting-definition reporting. Similarity and identity findings remain human-review items; they do not resolve conflicts automatically.

## Security and privacy

No credentials, private transcripts, machine state, customer data, or PC-BUILDER configuration details were ingested.
