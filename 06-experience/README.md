# Engineering Experience Records

This directory holds reviewable learning records from engineering work. It is not a model-training dataset and does not collect private chat histories. An assistant or operator must submit a sanitized record for knowledge to persist.

## Record a lesson

1. Create one Markdown record per useful observation in `inbox/`, named `YYYY-MM-DD-short-description.md`.
2. Use `../11-templates/experience-record-template.md`. Record the task, evidence and its source, environment, verified resolution, checks, applicability, and limits.
3. Mark unknown causes as suspected. Do not present agent-generated output as fact until checked against code, tests, or authoritative sources.
4. Remove secrets and personal/customer data. Prefer references to evidence over copied logs or conversation transcripts.
5. Leave new records in `inbox/`. They are unreviewed and must not be used as approved policy.

## Propose and promote reusable knowledge

- Move a lesson into `candidates/` only after generalizing it beyond one task and checking for duplicates or conflicts.
- Include a validation plan and limitations. Keep project-specific lessons in the matching project context.
- Human-reviewed promotion follows `../08-governance/skill-promotion-and-versioning.md`. The automatic updater is a separate path for narrowly qualified, evidence-bearing updates with a stored pre-change copy and rollback ID.
- Keep rejected or superseded records traceable in their designated folders; do not silently overwrite approved guidance.

## Sharing limits

Agents can share these records only if they can access the same working directory or a synchronized copy. Commit/sync behavior, agent permissions, and cloud-session visibility depend on the host environment and are not provided by these Markdown files.
