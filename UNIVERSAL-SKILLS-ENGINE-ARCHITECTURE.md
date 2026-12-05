# Universal Skills Engine Architecture

**Status:** Architecture proposal; not approved or implemented  
**Assessment date:** 2026-12-06  
**Scope:** One canonical skill library with compatible delivery to Claude Code, OpenAI Codex, GitHub Copilot, and future tested hosts.

## 1. Recommendation

Build a provider-neutral Skills Engine around a single canonical package for each skill. Use the open Agent Skills `SKILL.md` format as the portable content contract, and keep release, provenance, approval, and host-capability metadata in engine-owned manifests outside that file. Host adapters should select supported discovery locations and package metadata; they must not become separately maintained copies of the skill instructions.

The engine should install **project-local copies by default**, and support user-level installs only after explicit opt-in. It should verify a signed, immutable release before staging an update, preserve files it does not own, and record enough local state to restore the prior version. Automatic discovery and update checks are allowed only as separately authorized features; discovering a possible skill must never approve, publish, or install it.

Do not move or rewrite the five additional approved skills during this assessment. They currently reside under `.agents/skills/`, are recorded as Codex-compatible-only, and have existing provenance records. The path is also documented by GitHub as a Copilot skill location. That overlap is a material approval-scope issue for a later owner decision, not a reason to relocate or modify those files here.

## 2. Current-state repository assessment

### Observed repository state

- The active branch is `main`. The actual `git status --short` output showed numerous modified tracked files and untracked proposals, reports, manifests, tests, and source files, including changes under `.agents/skills/`, `universal-installer/`, `04-agent-adapters/`, and root-level architecture documents. These are preserved and were not edited.
- Some existing audit text says the worktree was clean. That is a historical audit snapshot and does not describe the worktree observed for this assessment.
- The repository README and `MANIFEST.json` describe an unreleased v1.2.0 candidate, two baseline Agent Skills, and five additional skills approved for Codex-compatible discovery. `06-audit/APPROVED-CODEX-SKILLS-20261206.json` records those five skills' purpose, source/provenance, license notes, limitations, and approval scope.
- The five additional skills remain under `.agents/skills/`. No files were moved, copied, or altered as part of this proposal.
- The existing Universal Installer copies an allowlisted repository knowledge tree into a project-local `AI-SKILLS/` directory, preserves existing files, and can write basic agent instruction files. It is not yet a complete per-skill distribution engine with per-host installation ownership, signed skill releases, automatic update checks, or live skill-load verification.
- Existing guarded synchronization allows `.agents/skills` Markdown paths but is not itself a universal multi-host skill package manager. Its authorization and Git publishing paths remain explicit.
- The existing knowledge lifecycle documents evidence capture, validation, human approval, versioning, and rollback. The provider-event contract prohibits inventing observations. These are useful foundations, but do not alone define a skill-specific release/install pipeline.
- Existing repository guidance keeps project context separate from reusable knowledge and states Ollama is optional and does not download models.
- The audit and adapter documentation report that actual Claude/Codex host behavior was unavailable or not functionally verified on the audited machine. This assessment likewise did not run any of the three agent hosts.

### Discovery overlap and approval concern

Official GitHub Copilot documentation lists all of `.github/skills`, `.claude/skills`, and `.agents/skills` as project skill locations, and lists `~/.copilot/skills` and `~/.agents/skills` for personal skills. VS Code's current reference lists harness-specific directories and additionally says its experimental Codex integration reads `.github/skills`. Thus:

1. `.agents/skills/` cannot be treated as Codex-exclusive.
2. `.github/skills/` cannot be assumed invisible to Codex when using the VS Code Codex integration.
3. A repository can expose the same skill to more than one agent/harness through one directory; copying it into every supported directory can cause duplicates.
4. The present five-skill Codex-only approval and their current path need an explicit owner decision and actual host tests before broader compatibility is claimed.

No automatic move or compatibility reclassification is proposed.

## 3. Canonical skill schema

### Portable content

Every canonical skill is a directory containing `SKILL.md` and optional referenced resources. The canonical `SKILL.md` uses the common Agent Skills subset:

```yaml
---
name: example-skill
description: What the skill does and when to use it.
license: MIT
compatibility: Optional environment requirements, only when needed.
metadata:
  publisher: ai-skills
---
```

`name` and `description` are required; the name must match the directory, use lowercase letters/numbers/hyphens, and meet the standard's length rules. `license`, `compatibility`, and string-valued `metadata` are optional standard fields. The body should be host-neutral Markdown; resource links must be relative to the skill root and use portable path separators.

Do not include provider-only frontmatter, dynamic host prompt injection, shell-specific assumptions, or permission grants in a canonical skill. In particular, omit `allowed-tools` by default: it is experimental in the standard and can act as tool pre-approval in host implementations. A skill must not expand the host's permissions or bypass its approval model.

### Engine release metadata

Keep management metadata in a separate, validated `skill.yaml` or JSON equivalent rather than duplicating it in `SKILL.md`. At minimum it records:

- Stable skill ID, semantic version, release status, and canonical package path.
- Exact file inventory and cryptographic digests for every distributed file.
- Provenance sources, author/rights notes, license evidence, and known limitations.
- Proposal, validation, approval, and release-record references.
- Required capabilities and per-host status (`tested`, `unsupported`, or `not-tested`), including minimum tested host versions where known.
- Dependency declarations and whether any script/network access is required.

The signed release manifest is the authoritative version/hash record. A skill's frontmatter remains stable and portable; installation provenance belongs in an external engine state record, not an installer-specific mutation of the canonical `SKILL.md`.

### Capability rule

The shared body is eligible for a host only when its required features and referenced resources are supported and tested there. A host-specific feature that cannot be represented portably must either be omitted, supplied as non-instruction packaging metadata, or make that host incompatible. Do not silently rewrite guidance into a meaningfully different workflow.

## 4. Proposed directory structure

This is the target architecture, not a change made during the assessment:

```text
skill-library/
  catalog.json                     # IDs, released versions, lifecycle state
  schema/
    skill.schema.json
    release.schema.json
  skills/
    <skill-id>/
      SKILL.md                     # One authoritative instruction source
      skill.yaml                   # Version, provenance, capabilities, approvals
      references/                  # Optional canonical resources
      scripts/                     # Optional reviewed executable resources
      assets/                      # Optional templates/data
      adapters/                    # Optional metadata only; no copied instructions
        claude.yaml
        codex/
          agents/openai.yaml       # Generated/native UI metadata if required
        copilot.yaml
  proposals/
    <proposal-id>/                 # Unapproved; never installable
  engine/
    adapters/                      # Host discovery/package/install logic
    schemas/
  releases/
    <release-id>.json              # Signed immutable release manifests
  generated/                       # Build output only; never hand-edited

<project-root>/
  .ai-skills/
    install-state.json             # Managed paths, versions, hashes, backups
    handoff.md                     # This project's explicit agent handoff only
  .agents/skills/                  # Codex and potentially Copilot discovery
  .claude/skills/                  # Claude Code project discovery
  .github/skills/                  # Copilot project discovery; may overlap
```

The canonical library is not itself a host discovery path. Host directories are materialized outputs whose source version and hashes point back to the library/release. Build output is disposable and reproducible. Do not put project handoffs or private project knowledge into `skill-library/`, its catalog, proposals, or release artifacts.

During migration, the existing five skills stay at their current locations and retain their approval/provenance records. A future migration must preserve bytes or record an approved content change, map old path to canonical ID, retain source/provenance history, and prevent both a hand-maintained source and generated copy from becoming authoritative.

## 5. Agent compatibility matrix

| Host / surface | Documented skill locations and distribution | Portable format and notable differences | Engine compatibility decision |
|---|---|---|---|
| Claude Code | Project `.claude/skills/<name>/SKILL.md`; personal `~/.claude/skills/<name>/SKILL.md`; enterprise and plugin locations are also documented. Skills can be installed directly or bundled in Claude Code plugins/marketplaces. | Follows Agent Skills and adds controls such as invocation visibility, model/context/agent selection, hooks, and dynamic context injection. Plugin names can prefix slash commands. | Install the unchanged portable package into an opted-in project or user location. Use plugin packaging only when the plugin is intentionally needed; plugin manifests are generated packaging, not another skill source. |
| OpenAI Codex | Repository `.agents/skills/` (searched from working directory/ancestors); personal `$HOME/.agents/skills/`; admin `/etc/codex/skills`; system skills. Codex plugins can bundle `skills/` and use marketplaces. | Requires `name` and `description`; optional `agents/openai.yaml` supplies OpenAI UI/policy/dependency metadata. Codex plugin packaging is distinct from a standalone skill directory. | Use repo `.agents/skills/` or opted-in user path. Generate optional Codex UI metadata from engine metadata. Do not require a plugin for a standalone skill. |
| GitHub Copilot | GitHub documentation lists project `.github/skills/`, `.claude/skills/`, or `.agents/skills/`; personal `~/.copilot/skills/` or `~/.agents/skills/`. Copilot surfaces and cloud sessions can differ. `gh skill` supports preview, install, update, pinning, and publish (public preview, CLI 2.90.0+ per current docs). | Uses the open format; Copilot documents `allowed-tools` as pre-approval, and VS Code documents fields including `argument-hint`, `user-invocable`, `disable-model-invocation`, and experimental `context: fork`. CLI permissions can behave differently from other Copilot surfaces. | Treat all supported locations as potentially active. Prefer one chosen project path based on verified host set, detect duplicates across all paths, and never rely on directory location as an isolation boundary. Do not use `allowed-tools` to pre-approve actions. Use `gh skill` only as a separately reviewed distribution option, not as the engine's silent writer. |
| Future host | No location is assumed. Require documented discovery locations, supported fields, resource behavior, install/update mechanism, and a tested host/version before marking compatible. | May implement only part of the standard or add incompatible extensions. | Add a capability profile and conformance test first; default to `not-tested` and do not install. |

### Format compatibility conclusion

One minimal, standards-conforming `SKILL.md` can be consumed unchanged by all three product families when the skill uses only the common `name`, `description`, Markdown body, and portable resource convention. This is format portability, **not** proof that every host discovers the same path, interprets every field the same way, loads every resource, or invokes the skill reliably.

## 6. Adapter designs

Adapters implement a narrow engine contract:

```text
detect(harness, version)
listDiscoveryRoots(scope)
inspectSkill(name, roots)
planInstall(release, scope, userOwnedFiles)
stageInstall(release, plan)
verifyDiscovery(name, host)
rollback(transaction)
```

### Claude adapter

- Detect Claude Code separately from a Claude model running under another harness.
- Use `.claude/skills/` for repository scope and the documented personal directory only after user opt-in.
- Preserve `SKILL.md` unchanged. Generate a Claude plugin wrapper/manifest only when plugin distribution is selected and its install/update lifecycle is intentionally adopted.
- Do not translate host-only invocation controls into common fields. Reject or omit unsupported metadata rather than altering the workflow.

### Codex adapter

- Detect Codex CLI, VS Code Codex extension, and other Codex integrations as separate surfaces.
- Prefer repository `.agents/skills/` or opted-in `$HOME/.agents/skills/`; inspect ancestors and overlapping roots before writing.
- Generate optional `agents/openai.yaml` for Codex presentation/policy/dependencies from canonical metadata. Do not maintain a second instruction body in a plugin.
- Support plugin marketplaces as an optional distribution format; do not assume plugin refresh is equivalent to an engine-verified update.

### GitHub Copilot adapter

- Detect Copilot CLI, VS Code Copilot harness, Copilot cloud, and other product surfaces separately; a successful test in one is not evidence for the others.
- Inspect `.github/skills/`, `.claude/skills/`, and `.agents/skills/` at project scope, and supported personal roots only when explicitly selected. Detect duplicate names and differing hashes before installation.
- Support standard directory installs and optionally integrate with `gh skill` (preview/install/update/publish) after testing its behavior for the selected version. The CLI may add provenance metadata to `SKILL.md`; keep that output outside the canonical source and verify whether it changes managed copies.
- Do not set `allowed-tools` in canonical content or treat a missing permission declaration as a reliable permission prompt.

### Transformations and packaging

The default transform is **no transform of the canonical skill files**: copy the skill directory byte-for-byte, verify its tree hash, and write provenance to `.ai-skills/install-state.json`. Host UI metadata and plugin manifests may be generated as non-authoritative packaging. If a future host requires a content transformation, it must be deterministic, versioned, tested against semantic equivalence, and traceable to a source digest; otherwise mark that host unsupported.

## 7. Skill discovery, proposal, approval, and distribution lifecycle

Keep these states distinct:

1. **Observed:** a development task or maintainer identifies a possible reusable workflow. This is a signal only.
2. **Proposed:** a candidate package is drafted in `skill-library/proposals/`; it has no installable release status.
3. **Validated:** schema, file references, content/provenance, license, secret/privacy scans, duplicate/conflict checks, capability declarations, and security review pass.
4. **Approved:** an authorized human approves the exact proposal diff, version, scope, host compatibility claims, and distribution scope. Approval is attributable and recorded. The public [Skill Engine governance summary](skill-engine/GOVERNANCE.md) describes the proposed owner-held authorization boundary; current local records remain unauthenticated and privileged operations disabled.
5. **Released:** a protected release process creates an immutable version, digest manifest, provenance statement, and signature.
6. **Available:** the verified release is in the approved catalog/channel. Availability does not imply installation.
7. **Installed:** a user-approved engine plan materializes the release to compatible targets.
8. **Updated / rolled back / revoked:** the engine records an explicit transaction and outcome for each transition.

Discovery may create a sanitized proposal draft or notify a maintainer. It must not infer that a temporary fix is reusable, auto-approve, merge, publish, or install. Reuse existing knowledge-updater evidence gates where appropriate, but skill proposals additionally require host capability and package validation. No transcript or private project facts are copied into a shared candidate.

Publishing is a distinct, explicit authorization gate. Use protected branches, required independent review, required checks, signed release provenance, and an owner-approved release operation. GitHub publication, tags/releases, marketplace updates, `gh skill publish`, and pushes are not background side effects of approval or installation.

## 8. Install, update, uninstall, and rollback

### Install

1. User chooses a project or personal scope and approves exact target roots. Project scope is the safe default.
2. Adapter inspects every applicable discovery root, existing same-name skills, symlinks/reparse points, and ownership state.
3. Engine resolves an approved version from a trusted catalog, verifies signature, file inventory, hashes, schema, and compatibility.
4. Engine presents a plan: files to create, conflicts to preserve, host(s) that may discover the result, and required host restart/reload.
5. After confirmation, stage into a temporary sibling directory on the same volume; verify again; atomically replace only paths the engine owns where the platform allows.
6. Write an install-state record with canonical release ID, digest, host/scope, managed paths, previous state, and transaction result.

### Update

- Automatic update checks require opt-in and use only a selected trusted release channel. A newer catalog entry is a candidate, not permission to change files.
- The update engine downloads only the named skill artifact, not models or unrelated repositories. It verifies signature and digest before extraction, stages atomically, records a recoverable backup, and re-checks files immediately before replacement.
- If an installed managed file differs from the last engine hash, stop with a conflict; do not overwrite local edits. Offer compare, preserve-and-skip, or an explicitly approved replacement with backup.
- Record minimum/maximum supported host version and require a host reload when documented. Report update status per host; do not claim a live host loaded the new version without testing.

### Uninstall and rollback

- Remove only files that are both recorded as engine-managed and still match the installed digest. Preserve user additions, modifications, and unrelated files; remove directories only if empty and engine-created.
- Retain the prior verified release and transaction manifest. Roll back by staging that release, verifying it, and replacing only engine-managed paths.
- If file ownership is uncertain, a hash mismatches, the prior version is unavailable, or atomic replacement fails, stop and report recovery steps; never silently fall back to deletion.
- Keep backups local, access-controlled, bounded by retention policy, and free of private project data unless the user explicitly chose to back up that project's context.

### Cross-platform behavior

Implement filesystem logic once with platform-specific path normalization and tests for Windows, macOS, and Linux. Treat case sensitivity, Unicode paths, symlinks/junctions, permissions, antivirus/file locks, interrupted writes, and same-volume rename constraints explicitly. The initial safe implementation should use regular copied files, not symlinks. Do not update agent-global settings or register background services without separate opt-in.

## 9. Cross-agent project handoff and isolation

Store project context only inside the project (or its explicit local state), separately from the shared skill library. A small, human-readable `.ai-skills/handoff.md` can be shared by agents when the user chooses to keep it in version control. A local/private variant must be ignored and excluded from shared releases.

The handoff should include: project/repository identity; branch and commit; worktree status and relevant changed paths; task goal and acceptance criteria; completed work and evidence; remaining actions; decisions and rationale; tests actually run and results; known risks, blockers, and open questions; last-verified timestamp and handoff author/agent. Exclude secrets, credentials, unnecessary personal data, raw chat transcripts, and unreviewed logs.

On an agent switch, the next agent must independently inspect the current repository and handoff, validate whether recorded paths/tests are still current, and ask for missing context where material. Do not assume conversation history, model state, permissions, tools, billing plans, usage quotas, or unfinished background work transfer between agents. Handoff is a project artifact, not a transcript bridge.

## 10. Security and privacy threat model

| Threat | Required controls |
|---|---|
| Malicious or compromised skill, prompt injection, unsafe script | Treat skill files/resources as executable influence; review source and scripts, use provenance, scan package, omit tool grants, warn before installing untrusted releases, and test with least privilege. |
| Supply-chain or catalog compromise | Immutable versions, signed release manifest, pinned source/revision, digest verification, protected publishing workflow, independent review, revocation process, and no unsigned fallback. |
| Path traversal, symlink/junction escape, race during replacement | Normalize and constrain every path under an approved root; reject traversal and unexpected links; re-check before commit; stage on the target volume; use exclusive creation/atomic rename where available. |
| Overwrite/removal of user-owned skills | Record ownership and hashes; preserve unknown paths; report same-name and modified-file conflicts; never recursively delete a host discovery root. |
| Duplicate discovery / incompatible approvals | Enumerate overlapping roots and harnesses; detect same-name/different-hash packages; treat a shared path as visible to every documented consumer; require approval for every claimed host scope. |
| Private project information leaking into reusable skills | Separate schemas, storage, and release allowlists; sanitize proposals; exclude handoffs, project memory, logs, and local state from release artifacts; require a privacy review. |
| Unsafe automation or privilege expansion | Require opt-in for background checks, global locations, settings changes, privileged roots, and publishing; keep tool permissions to the host's own authorization system. |
| Rollback failure or downgrade attack | Retain verified previous releases, signed version metadata, explicit rollback transactions, minimum version/revocation policy, and failure-injection tests. |
| Local model/runtime data egress | Ollama remains optional and local-only; never download or auto-pull models. Do not send project context, prompts, or skills to an external model service unless separately authorized. |

## 11. Testing and host verification strategy

### Offline tests

- Validate the common schema and host-specific metadata separately; reject unknown/incompatible fields rather than silently dropping them.
- Verify the canonical skill tree hash is identical in each plain-file install output and that no adapter edits `SKILL.md`.
- Test deterministic packaging, duplicate-name conflicts, same-name/different-hash detection, unsupported capability rejection, license/provenance completeness, and release signature/hash failures.
- Exercise no-clobber behavior for user-owned and user-modified files; verify exact before/after state for install, update, uninstall, and rollback.
- Inject failures during download, extraction, hash verification, staged write, atomic rename, state persistence, and recovery.
- Test path traversal, UNC/root paths, symlinks/junctions, path case, Unicode, permission denial, and file-lock behavior on Windows/macOS/Linux. Report unsupported host-specific cases as limitations, not passes.
- Verify proposals are never installable before approval/release and publishing cannot run from a discovery or install operation.
- Verify project handoff/private state is excluded from distribution artifacts and Ollama commands never invoke model download/pull.

### Required real-host discovery tests

For each exact host surface and version, use a harmless test skill with a unique name, a distinctive referenced resource, and a non-destructive task. Record host/version, OS, workspace root, exact install path, and result.

1. Confirm the host lists the skill at the documented path and reports the expected source path.
2. Invoke it explicitly, then trigger a separate harmless automatic-match prompt; verify the correct instructions and referenced resource are actually loaded.
3. Install identical test content in overlapping locations and verify deduplication, precedence, or conflict behavior. Include Copilot with `.agents/skills` and Codex with `.github/skills` where applicable.
4. Update to a test version, verify host reload behavior, and verify rollback restores the original content.
5. Repeat with an existing user-owned same-name skill and confirm the engine preserves it.
6. Verify project-scope installation does not write user/global agent settings and that cloud/remote surfaces are separately tested rather than inferred from local results.

The test matrix must separately cover Claude Code CLI and plugin path if supported; Codex CLI, Codex IDE/extension, and plugin route if supported; Copilot CLI, VS Code Copilot, and cloud surfaces if supported. A successful filesystem copy, documentation check, CLI `--help`, or host skill-list entry alone is not functional verification.

## 12. Incremental implementation roadmap and exit criteria

| Phase | Work | Measurable exit criteria |
|---|---|---|
| 0. Approve architecture and scope | Resolve canonical directory, target hosts/surfaces, `.agents` overlap, treatment of current five skills, trust root/signing policy, and desired install scopes. | Owner records each decision; no code or host configuration is changed. |
| 1. Inventory and schema | Build a read-only inventory of existing skill sources/provenance; add schema and validator in an isolated branch; establish new canonical library without moving existing five. | Every discovered skill has one declared source, approval state, provenance record, and compatibility status; validator checks all fixtures and reports all existing items without modifying them. |
| 2. First non-destructive pilot | Add one newly authored, low-risk, cross-agent skill through the approved lifecycle; generate preview packages for all three hosts. | Canonical hash matches all output skill trees; no host extension changes the body; unsupported fields fail closed; no existing skill or runtime behavior changes. |
| 3. Proposal and approval workflow | Add evidence-bearing proposals, validation, reviewer/owner approval records, and distinct release authorization, following the owner trust and signing architecture. | Unapproved/candidate items cannot enter installable catalog; signatures bind exact payloads; key/registry/replay tests pass; proposal discovery cannot publish or install. |
| 4. Local project installer | Add preview/apply, ownership manifests, safe conflict handling, version verification, update, uninstall, and rollback for one OS. | Repeat install is idempotent; all managed/user-owned conflict tests pass; failure injection demonstrates exact restoration; no agent-global settings are modified. |
| 5. Host adapters and real discovery | Add Claude/Codex/Copilot adapters one at a time; test every advertised host surface and overlapping roots. | Each adapter passes the real-host matrix for named versions; status is `not-tested` for all other versions/surfaces; collisions and permission boundaries are demonstrated. |
| 6. Cross-platform and automatic updates | Extend filesystem and host tests to Windows/macOS/Linux; add opt-in background update checks for signed approved releases only after the separate security gates in [OWNER-TRUST-SECURITY-TEST-PLAN.md](skill-engine/OWNER-TRUST-SECURITY-TEST-PLAN.md) pass. | Three-OS CI passes path/transaction tests; opted-in updates verify signatures and can roll back; offline, revoked, modified, stale-registry, and interrupted cases fail safely. |
| 7. Migrate approved legacy skills and scale | Only after owner decision, migrate existing skills while preserving approval and provenance; add future-host conformance process. | Each migration has hash/provenance mapping and approval; no independently edited duplicate remains; future hosts remain unavailable until conformance evidence passes. |

## 13. Known limitations and unresolved decisions

1. **Canonical root:** approve `skill-library/` as the authoritative library location and its relationship to existing `01-universal-skills/` Markdown before implementation.
2. **Existing five skills:** decide whether their Codex-only scope remains appropriate given GitHub Copilot's documented support for `.agents/skills/`. This assessment does not change their scope or location.
3. **Overlap policy:** decide the default when a host supports multiple paths and a user has a same-name skill. Recommendation: one selected managed root, conflict rather than overwrite, never duplicate automatically.
4. **Trust/signature mechanism:** the public [Skill Engine governance summary](skill-engine/GOVERNANCE.md) describes a proposed owner-held signature model, JCS canonicalization, a pinned trust root, registry rotation/revocation, and recovery. It is not approved for production runtime use; signing, verification, approval decisions, release creation, and publishing remain disabled.
5. **Approval authority:** identify who may approve new skill content, host compatibility, releases, and GitHub publication; these are distinct decisions.
6. **Automatic behavior:** decide whether “automatic install/update” means an explicit one-time opt-in to a background updater, host marketplace update, or project bootstrap. No host path alone supplies a cross-agent automatic-update guarantee.
7. **Cloud agent support:** local paths and personal skills may not be available in cloud or remote sessions. Test each surface and scope separately.
8. **Codex/Copilot preview features:** Codex plugin marketplace and Copilot `gh skill` features can evolve; pin/test tool versions and retain direct-file installation as a fallback only when proven safe.
9. **Actual host evidence:** no live Claude, Codex, or Copilot discovery test was performed for this proposal. Official documentation supports the locations in the matrix, not a claim that this repository or a future package works on a particular installed host.
10. **Ollama:** keep optional/local-only. Model availability and resource fit are independent of skill installation; no architecture step may automatically download a model.

## 14. Milestone 6 owner trust and signing design

Historical owner-trust proposals are retained outside the public distribution. The public [Skill Engine governance summary](skill-engine/GOVERNANCE.md) and [security test plan](skill-engine/OWNER-TRUST-SECURITY-TEST-PLAN.md) describe the generic boundary and validation gates without distributing owner-specific decision records.

This documentation does not resolve repository ownership policy, create keys or a registry, implement signing/verification, enable privileged CLI operations, alter existing approval records, approve the canonical pilot, migrate skills, install/synchronize packages, or publish anything. Existing local approval/release validation remains structural/hash review only; its `unverified-local-claim` status is unchanged.

## 15. Official references reviewed

Documentation was retrieved on 2026-12-06; host behavior and feature availability can change.

- [Agent Skills specification](https://agentskills.io/specification) — directory structure, required/optional frontmatter, and resource conventions.
- [Claude Code skills](https://code.claude.com/docs/en/skills) — standard compatibility, Claude-specific frontmatter, skill locations, and invocation.
- [Claude Code plugin overview](https://code.claude.com/docs/en/plugins/overview) and [install/manage plugins](https://code.claude.com/docs/en/plugins/install) — plugin packaging and explicit install scopes.
- [OpenAI build skills](https://learn.chatgpt.com/docs/build-skills) — Codex skill layout, locations, discovery, optional `agents/openai.yaml`, and plugin distribution.
- [OpenAI plugin packaging](https://developers.openai.com/plugins/build/plugins) — plugin manifests, `skills/` packaging, and marketplace distribution.
- [GitHub Copilot Agent Skills](https://docs.github.com/en/copilot/concepts/customizations/agent-skills) — Copilot surfaces and overlapping project/personal paths.
- [GitHub Copilot add skills](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills) — skill structure, `gh skill` preview/install/update/publish, and trust warning.
- [GitHub Copilot CLI add skills](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills) — CLI paths, reload/list/get, tool permission caveats, and CLI lifecycle.
- [VS Code Agent Skills reference](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference) — harness-specific locations, Copilot/Codex overlap, optional fields, and experimental forked context.
- [VS Code agent harnesses](https://code.visualstudio.com/docs/agents/run/agent-harnesses) — distinct Copilot, Claude, and Codex harnesses and session behavior.
- Repository evidence: `README.md`, `MANIFEST.json`, `06-audit/APPROVED-CODEX-SKILLS-20261206.json`, `UNIVERSAL-INSTALLER-AUDIT-REPORT.md`, `universal-installer/README.md`, `universal-installer/src/setup.mjs`, `universal-installer/src/sync.mjs`, `08-governance/skill-promotion-and-versioning.md`, `04-agent-adapters/provider-event-contract.md`, `docs/PROVENANCE.md`, and `SECURITY-AND-SAFETY-SPEC.md`.
