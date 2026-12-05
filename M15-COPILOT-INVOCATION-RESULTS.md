# M15 - Copilot Invocation Results

## Status

**NOT VERIFIED - GitHub Copilot unavailable in the audited environment.**

No synthetic skill was placed in an actual Copilot host workspace, no Copilot Agent Mode instruction was submitted, and no claim is made about host discovery or invocation.

## Planned negative-control pattern

If the required Copilot extension becomes available in a later authorized run:

1. Create an isolated workspace.
2. Install or stage the synthetic skill only in `.github/skills/responsive-overflow-evidence-review/`.
3. Submit a task that requires viewport evidence and omit the skill instructions from the prompt.
4. Require evidence of the distinctive phrase `M15-RESPONSIVE-OVERFLOW-PASS`.
5. Repeat the task with the temporary skill removed as a negative control.
6. Capture the exact skill-loader indication, VS Code/Copilot build, and observable instruction-following evidence.

No such test evidence exists in M15.

