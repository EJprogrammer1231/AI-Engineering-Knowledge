# VS Code Agent Adapter Notes

The package provides Agent Skills under `.agents/skills/`, including `knowledge-updater` and `agent-skill-builder`. VS Code documents Agent Skills for GitHub Copilot and other skills-compatible agents, but supported locations and discovery depend on the selected agent harness and version. Do not assume that every VS Code agent discovers this repository's `.agents/skills/` directory by default. See the [VS Code Agent Skills guide](https://code.visualstudio.com/docs/agent-customization/agent-skills).

Open the `AI-SKILLS` directory as the workspace/repository so its `.agents/skills/` directory is in scope. Check the exact VS Code agent and version for its supported skill locations and instruction precedence. Test with a harmless task that should trigger a skill; ask which skill was loaded and verify the behavior. Do not infer discovery from file presence, and do not assume one agent can see another agent's local files or conversation history.

The repository separates host scope explicitly. Codex-compatible project discovery uses `.agents/skills/`. GitHub Copilot's documented project discovery location is `.github/skills/`. The five approved Codex-only skills live only under `.agents/skills/`; repository validation fails if any of them is copied under `.github/skills/`. VS Code selection of a Copilot harness does not by itself prove discovery of `.agents/skills/`; live Copilot discovery must be tested in VS Code or with Copilot CLI separately.

The skills use the standard `SKILL.md` name and required `name`/`description` frontmatter. They do not pre-approve tools or grant filesystem permissions. See [`knowledge-updater-integration.md`](./knowledge-updater-integration.md) for local search, update, and rollback tools.
