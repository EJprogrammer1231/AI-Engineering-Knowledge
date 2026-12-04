---
name: agent-skill-builder
description: Convert a focused Markdown guide or repeatable workflow into a portable Agent Skill while preserving canonical guidance, evidence, and approval boundaries.
---

# Agent Skill Builder

Use this workflow when asked to turn existing Markdown guidance into a reusable, discoverable AI skill. A skill is an instruction package an agent can load for a task; it is not a new model or automatic memory service.

## Build a skill

1. Identify the `AI-SKILLS` package root and read the source Markdown, its references, and relevant governance guidance before editing.
2. Select one bounded task or repeatable workflow. Do not create one skill per file by default, bundle unrelated topics, or copy the entire knowledge base into every skill.
3. Keep existing approved Markdown as the canonical detailed reference unless the user explicitly requests migration. Make `SKILL.md` a concise, actionable entry point that links to relevant source files with paths that resolve from the skill directory.
4. Create the skill at `.agents/skills/<lowercase-hyphenated-name>/SKILL.md`. Its YAML frontmatter must include a unique lowercase hyphenated `name` matching the directory and a `description` that says when to load it.
5. Cover the goal, when to use the skill, required context, ordered procedure, expected output, verification, failure modes, and security/privacy limits where relevant.
6. Preserve attribution and limitations. Do not turn a hypothesis, one-off workaround, or candidate into approved policy. Do not add scripts, pre-approved tools, or external dependencies unless needed and reviewed.
7. Validate frontmatter and links, align instructions with current approved guidance, and test with a harmless example. Report observed checks; do not claim a host discovered the skill without testing that host.
8. Update the relevant README or skill index so maintainers can find the new entry point. Keep the change scoped and preserve the source.

## Review before promotion

Materially changed shared skills must pass evidence, duplicate/conflict, security, and validation checks in `08-governance/skill-promotion-and-versioning.md`. A skill's location does not make its guidance approved.
