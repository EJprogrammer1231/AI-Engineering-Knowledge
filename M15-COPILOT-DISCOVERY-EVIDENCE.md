# M15 - Copilot Discovery Evidence

## Discovery status

GitHub Copilot discovery could not be tested because no identifiable GitHub Copilot extension/build was returned by the local environment audit.

## Package locations

| Location | Test status | Evidence |
|---|---|---|
| `.github/skills/<skill-id>/` | Not live-host verified | The repository's `.github/skills/` package adapter was not invoked against a live Copilot workspace |
| `.agents/skills/<skill-id>/` | Not live-host verified | No GitHub Copilot extension/build was available to observe discovery |

The repository implementation contains separate package and inventory behavior:

- The Copilot adapter writes a proposed, low-risk, managed package beneath `.github/skills/<id>/`.
- The alternate discovery check refuses an existing `.agents/skills/<id>/` or `.claude/skills/<id>/` copy.
- The skill inventory reports duplicate IDs across `.github/skills/` and `.agents/skills/`.

These are implementation observations, not live Copilot discovery evidence.

## Exact blocker

`code --list-extensions --show-versions` returned VS Code extensions but no `GitHub.copilot` or `GitHub.copilot-chat` extension. Therefore no user instruction, host skill-loading indication, or invocation phrase was submitted to Copilot.

