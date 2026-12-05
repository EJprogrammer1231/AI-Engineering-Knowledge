# M14 - Rollback Validation

The rollback planner is read-only and inspectable. It requires explicit simulated authorization and exact previous version metadata.

It rejects:

- Unauthorized rollback
- Missing previous version
- Missing provenance
- Corrupt content or metadata hash
- Skill-ID substitution
- Interruptions; it returns a plan only and performs no rollback

No production rollback operation was exposed or executed.
