# M21 Post-Commit Validation Plan

Execute this procedure only after a separate explicit owner authorization and after staging exactly the approved 116-path list.

1. Stage only the approved exact path list.
2. Inspect staged diff and staged status.
3. Verify no excluded or unrelated file is staged.
4. Commit with `Prepare AI-Engineering-Knowledge v1.2.0 release candidate`.
5. Record the commit SHA.
6. Clone that exact commit into a fresh temporary directory.
7. Run `npm ci`.
8. Run `npm test`.
9. Run `npm run check`.
10. Run `npm run validate`.
11. Run `npm run integrity -- --check`.
12. Verify the release manifest and exclusions.

A failed check stops the release process. Push, tag, release, and publication remain separate authorization decisions.
