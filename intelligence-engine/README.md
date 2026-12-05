# Intelligence Engine

The Intelligence Engine is a provider-agnostic JavaScript module for proposing, evaluating, and tracking knowledge lifecycle work. It is an experimental library, not an autonomous agent, ingestion service, or completed real-agent delivery workflow. It does not connect to providers, publish knowledge, or activate owner approval.

## Requirements and checks

- Node.js 20 or newer.
- No external runtime dependencies.
- Install and run checks from the repository root:

```text
npm install
npm test
npm run check --workspace=ai-skills-intelligence-engine
```

The root `npm test` and `npm run check` commands include this package automatically.

## API

Import the library from `intelligence-engine/src/lifecycle.mjs`:

```js
import {
  advanceProposal,
  createProposal,
  detectGap,
  freshnessDecision,
  prioritizeGaps,
  recommendSource
} from "./intelligence-engine/src/lifecycle.mjs";
```

The module creates evidence-backed proposal records, enforces sequential lifecycle stages, reports risk cues, ranks declared gaps, and recommends sources as unapproved. Risk classification is advisory only. `advanceProposal` does not replace human approval or verify the truth of supplied evidence.

## Boundaries

- Source recommendations remain `RECOMMENDED_NOT_APPROVED`.
- Risk classification reports `NOT_ACTIVATED`; it is not an authorization system.
- No generated proposal is canonical knowledge.
- The unfinished `07-evaluation/real-agent-knowledge-delivery/` arms are not workspaces or product functionality. Their TODO implementations fail their current tests and remain explicitly unaccepted.

Review the tests in `intelligence-engine/test/` before relying on behavior beyond the documented pure-function API.
