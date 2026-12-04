# Project instructions

## Instruction hierarchy

Follow applicable system and developer instructions first, then the user's request. Within the project, follow the nearest applicable `AGENTS.md` and existing project documentation. Preserve existing instructions and resolve conflicts before making changes.

## Working expectations

- Inspect the existing code, configuration, and tests before changing the project.
- Follow established conventions and keep changes within the requested scope.
- Use the project's existing verification commands only after confirming they are defined and safe to run.
- Do not claim that a check passed unless it was run and passed.

## Security and secrets

- Do not expose, copy, or commit credentials, tokens, private keys, or local secret files.
- Keep configuration examples free of real secrets.
- Validate untrusted input and prefer safe, bounded operations.

## Knowledge tools

When the `aiSkillsKnowledge.search_knowledge` MCP tool is available and relevant, use it to look up reusable guidance. Availability is not guaranteed. Do not copy the AI-SKILLS knowledge base or its MCP configuration into this project.

## Project-specific guidance

{{TECHNOLOGY_GUIDANCE}}
