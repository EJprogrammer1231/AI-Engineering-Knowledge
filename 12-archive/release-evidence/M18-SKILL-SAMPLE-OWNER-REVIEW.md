# M18 Skill Sample Owner Review

## Decision A — `read-only-change-review`

**Owner decision required. No selection is made in this report.**

### Source and metadata

- Canonical source: `skill-library/skills/read-only-change-review/SKILL.md`
- Metadata: `skill-library/skills/read-only-change-review/skill.json`
- Version: `0.1.0`
- Provenance claim: first-party; repository-authored; no external source material.
- Lifecycle: `proposed`.
- Approval: `proposed`, scope `none`, no approved hosts.
- Risk metadata: `low`.
- Embedded content digest: SHA-256 `c2a98971daf9ce7ce25032a3e01a86f08b4cd53881c7c529755f962d7d505b2a`.
- The M17 distribution manifest currently lists both files as required public distribution content. This classification does not grant approval.

The instructions describe a read-only review of a supplied code change. The source and metadata declare no external sources or package dependencies. The repository MIT license and owner provenance statement apply only to original material for which the owner has rights; authorship has not been independently established file by file.

### Discovery and installation state

- The canonical files are under `skill-library/`, not `.agents/skills/`, `.github/skills/`, or `.claude/skills/`; their presence there does not make them automatically discoverable by a host.
- `skill-engine` documents an explicit `package-copilot --skill read-only-change-review --workspace <absolute-path>` command. The engine can materialize it into a caller-selected workspace. This is manual packaging/installability, not automatic discovery or approval.
- Metadata records one isolated Copilot Agent Mode invocation as tested, without the host build version. M18 did not repeat that interaction; this is not evidence of general Copilot compatibility or live host discovery. Codex is recorded as not tested.
- Existing `skill-engine` tests and the engine README refer to this sample. It is not required for root npm installation, but the current full engine test/demo content depends on it. Excluding it from the public payload without changing those tests or docs would leave a known content dependency unresolved.

### Owner choices

1. **Retain** both files as a clearly labeled proposed, non-approved engine sample. Keep the sample out of approved host discovery and do not describe it as an approved skill.
2. **Exclude** both files from the public release. Before that scope can be called complete, explicitly resolve the engine tests and README that currently depend on the sample.

**Current state:** pending owner decision. The sample was not modified, promoted, approved, staged, or installed by M18.
