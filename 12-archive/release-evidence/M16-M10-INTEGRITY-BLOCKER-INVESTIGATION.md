# M16 - M10 Integrity Blocker Investigation

## Root cause

M15 reported `05-project-context/projects/m10-windows-provider-prototype/README.md` as unclassified. The generator first enumerates the worktree, finds no prior manifest entry or special rule, and exits before calling `writeJson` for either inventory.

This was not a malformed manifest or hashing failure. It was an incomplete manifest classification policy for a newly created project-specific M10 prototype context subtree.

## Artifact disposition

The four M10 project-context files were classified as `EXCLUDE_PRIVATE_OR_RUNTIME`:

- `README.md`
- `change-log.md`
- `implementation-plan.md`
- `requirements-register.md`

Disposition rationale:

- They describe one prototype/project context rather than reusable canonical knowledge.
- They contain project-state, host/evaluation, owner-decision, and implementation references.
- They are not required by the public developer onboarding path.
- Exclusion preserves them locally without silently deleting or moving them.

## Code correction

The integrity generator now classifies:

- `05-project-context/projects/**` as private/runtime project context.
- M9-M13 milestone evidence as private/runtime or owner-decision context.
- M14-M16 milestone evidence as optional public documentation.
- `skill-engine/**` and `skill-library/**` as required public distribution.
- `UNIVERSAL-SKILLS-ENGINE-ARCHITECTURE.md` as required public distribution.

No validator semantics were weakened: unknown files outside these explicit rules still fail closed.

## Verification

- `npm run integrity`: passed.
- `npm run validate`: passed the release integrity check with 250 required/optional/approved-skill files.
- Focused test: `node --test skill-engine/test/m16-distribution.test.mjs`: 1/1 passed.
- Complete skill-engine suite: 88/88 passed.

