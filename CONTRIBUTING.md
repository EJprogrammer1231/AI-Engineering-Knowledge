# Contributing

This checkout is an unreleased candidate, not an open contribution intake. Public issues and pull requests are visible publicly. Do not submit security details, confidential prompts, credentials, private paths, customer or employer information, personal data, or sensitive logs through them.

Before a public contribution process is enabled, the owner must approve how contributions are reviewed and accepted. Do not assume that opening a pull request grants permission to change approved global guidance, promote a candidate skill, or make a release.

## Preparing a change for review

- Keep examples generic and evidence-based.
- Identify sources and license terms for third-party text, code, data, or assets. Do not include material whose reuse rights are unclear.
- Preserve the distinction between approved guidance and candidate skills.
- Report the exact checks run and observed results. Do not claim an unrun test or host integration.

## Local checks

Use Node.js 20 or newer. The packages have no external runtime dependencies.

From the repository root:

```text
node scripts/validate-knowledge.mjs
```

From `knowledge-updater/`:

```text
npm test
npm run validate
```

From `project-bootstrap/`:

```text
npm test
npm run check
```

The Project Bootstrap init-Git test is not included while the provenance of one mock Git diagnostic remains unresolved. The available tests do not cover that command's integration behavior.
