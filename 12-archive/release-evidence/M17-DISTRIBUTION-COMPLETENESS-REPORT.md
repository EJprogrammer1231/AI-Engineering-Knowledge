# M17 - Distribution Completeness Report

## Result

The dirty candidate contains each requested component and the public distribution manifest classifies each included file. This is a worktree inventory, not proof that the files exist in a clean clone of the current committed revision.

## Required components checked

| Component | Evidence and location | Result |
|---|---|---|
| Canonical engineering knowledge | `00-core/`, `01-universal-skills/`, `02-specialized-skills/`, `03-technology-adapters/`, `04-agent-adapters/`, `09-shared-knowledge/`, `10-workflows/`, `11-templates/` | Present; selected files are classified for distribution |
| Approved Agent Skills | `.agents/skills/` and `MANIFEST.json` | Two baseline skills and five owner-approved Codex-compatible-only skills are listed; host discovery is not implied |
| Proposed engine pilot | `skill-library/skills/read-only-change-review/` and `skill-engine/` | Present as proposed/unapproved first-party engine pilot content; not an approved Agent Skill and not in `.agents/` host-discovery paths. Owner must decide whether this sample remains in a public release |
| Universal Skills Engine | `skill-engine/`, `skill-library/`, `UNIVERSAL-SKILLS-ENGINE-ARCHITECTURE.md` | Present; `skill-engine` is a root workspace; the library is content |
| Knowledge Brain | `universal-installer/src/knowledge-brain.mjs` | Present within the Universal Installer |
| Knowledge Updater | `knowledge-updater/` | Workspace, CLI, MCP server, tests, and documentation present |
| Intelligence Engine | `intelligence-engine/` | Workspace, tests, and documentation present |
| Project Bootstrap | `project-bootstrap/` | Workspace, templates, tests, and documentation present |
| MCP integrations | `.mcp.json`, `knowledge-updater/src/mcp-server.mjs`, `04-agent-adapters/` | Configuration and implementation present; live host behavior remains unverified |
| Agent adapters/configuration | `04-agent-adapters/`, `.github/`, `AGENTS.md` | Present as guidance/configuration, not as live integration evidence |
| Templates and onboarding | `11-templates/`, root and package READMEs | Present |
| Tests and validation tools | workspace `test/` trees, `skill-engine/test/`, `scripts/` | Included; root test/check scripts cover all five workspaces |
| Package manifests and lockfile | Root and five workspace `package.json` files; root `package-lock.json` | Present in candidate; no module-local lockfiles |

The evaluation arms under `07-evaluation/real-agent-knowledge-delivery/` remain classified as unrelated/unapproved experiments and are not workspaces or product functionality. Their presence as excluded files is disclosed rather than silently omitted. Nested package manifests in that excluded evaluation do not participate in root installation.

## Inventory

The generated manifest records 327 worktree files: 176 required, 56 optional, 28 approved Codex-only skill files, 53 private/runtime exclusions, 14 unrelated/unapproved exclusions, and zero secret/sensitive, MOPA, or file-level owner-review classifications. These file classifications do not make proposed content approved: the `read-only-change-review` pilot is explicitly proposed/unapproved and currently included as engine sample content. The release-integrity inventory contains 259 selected file hashes (the integrity inventory does not hash itself). Rights/provenance follow-up and the pilot inclusion decision are tracked in the safety report. Exact per-file classifications and hashes are in `06-audit/PUBLIC-DISTRIBUTION-MANIFEST-20261205.json` and `RELEASE-INTEGRITY-MANIFEST.json`; those counts describe the local candidate snapshot.

No selected path is named for PC-BUILDER or MOPA. MOPA mentions in historical/M17 safety reports are exclusion-policy references, not MOPA materials or dependencies. Generic archive and governance structure is retained.

The first public-only snapshot validation found links from Skill Engine documentation into excluded owner-decision files. Those links now point to the public governance summary or state that historical owner-decision records are outside the distribution. No excluded records were copied into the snapshot; final `npm run validate` passes.

## Findings

- No required component was found missing from the dirty candidate.
- The only canonical `skill-library/` pilot is proposed and unapproved. Its inclusion is not a host-discovery or approval action, but the owner should explicitly review whether to retain the sample in a public release.
- The Universal Skills Engine is now exposed to the root npm workflow instead of relying on a separate manual test command.
- The Knowledge Brain has one implementation location under Universal Installer, not a duplicate workspace.
- `skill-library/` is correctly treated as content rather than an installable package.
- The current committed remote revision still lacks root packaging and therefore does not contain this complete candidate distribution.
