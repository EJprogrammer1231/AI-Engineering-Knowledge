# AI-SKILLS Engine Milestone 1

This local Node.js tool inventories Agent Skills, validates versioned engine metadata, and previews Copilot/Codex packaging. It uses Node.js built-ins and `canonicalize` for RFC 8785 canonical JSON in trust/signature verification. Inventory, validation, and preview are read-only. The explicit `package-copilot` command writes one managed package only beneath the absolute workspace path supplied by the caller; it refuses unmanaged destinations and alternate discovery-path duplicates.

Run from the repository root:

```text
node skill-engine/src/cli.mjs inventory
node skill-engine/src/cli.mjs validate --skill skill-engine/test/fixtures/sample-skill
node skill-engine/src/cli.mjs preview
node skill-engine/src/cli.mjs package-copilot --skill <canonical-skill-id> --workspace "<absolute-isolated-workspace>" [--root "<repository-root>"]
node --test skill-engine/test/skill-engine.test.mjs
```

Use `--root <directory>` to inspect another repository. Skill paths passed to `validate` must be relative to that root and cannot escape it.

## Metadata v1

The JSON Schema is [skill-metadata.v1.schema.json](schema/skill-metadata.v1.schema.json). Each canonical skill directory uses a `skill.json` sidecar for stable ID, semantic version, catalog description, provenance, approval scope/record, content digest, Copilot/Codex compatibility declarations, required capabilities, dependencies, risk, and lifecycle. Portable instructions remain in `SKILL.md`; adapters do not duplicate them.

`content.sha256` is SHA-256 over all regular skill content files except engine metadata (`skill.json` and the generated `.skill-engine-managed.json` marker). Files are ordered by normalized `/`-separated relative path. For each file, the hash input is the UTF-8 path byte length, `:`, path bytes, content byte length, `:`, and raw content bytes. Symbolic links and special filesystem entries are rejected.

The inventory reconciles existing approval records but does not infer a host approval from a path. GitHub documents `.agents/skills/` as a Copilot location; the five entries recorded as Codex-compatible-only are reported with that scope unchanged and flagged for owner review because of the discovery overlap.

The preview uses only `test/fixtures/sample-skill`, which is proposed and not installable. It describes `.github/skills/` and `.agents/skills/` outputs without creating either directory. Codex `agents/openai.yaml` presentation/policy metadata is optional; the canonical skill files require no transformation. Preview output is not evidence of live Copilot or Codex discovery.

The repository root package scripts and existing manifests are intentionally not modified in this milestone. Invoke these tests and commands directly.

## Fixture and packaging boundary

The preview and packaging tests use only `test/fixtures/sample-skill`, which is proposed and not installable. Preview does not create host-discovery directories. Actual package generation is an explicit caller-selected operation and does not approve or publish a skill. No unapproved candidate proposal is included in the public distribution. The owner-approved `read-only-change-review` and `codebase-map-architecture-review` Skills are distributed from canonical `.agents/skills/` packages and byte-identical `.github/skills/` mirrors; the preserved `skill-library/` source copy for read-only-change-review remains excluded. The Codebase Map review Skill approves only the review workflow, not the underlying architecture or its phase gates.

## Milestone 4 approval and release governance

Approval and release control is implemented in `src/governance.mjs` with versioned schemas in `schema/approval-record.v1.schema.json` and `schema/release-manifest.v1.schema.json`. It does not modify, approve, release, publish, or migrate any skill.

Lifecycle transitions are fail-closed:

- `discovered -> proposed | rejected`
- `proposed -> validated | rejected | suspended`
- `validated -> approved | rejected | suspended`
- `approved -> released | revoked | suspended`
- `released -> distributed | deprecated | revoked`
- `distributed -> deprecated | revoked`
- `suspended -> proposed | validated | approved | rejected | revoked`
- `deprecated -> revoked`
- terminal states: `rejected`, `revoked`

An approval record binds the skill ID, exact semantic version, canonical content SHA-256, approver identity, owner authorization reference, UTC timestamp, scope, target agents, risk, status, and optional expiration/review requirement. Content or metadata changes invalidate the binding until explicit reapproval. Approval scope is not expanded by discovery, host overlap, or Copilot invocation.

A release manifest binds the canonical source, content and metadata hashes, approval reference, target agents, validation evidence, timestamp, and lifecycle state. Duplicate release IDs are rejected. Publishing is intentionally separate: `preparePublishing()` requires a valid release and a separate authorization object; it is preview-only and performs no network, Git, or filesystem publication.

### Release manifest example

```json
{
  "schemaVersion": "1.0.0",
  "releaseId": "rel-example-skill-1-0-0",
  "skillId": "example-skill",
  "version": "1.0.0",
  "canonicalSource": "skill-library/skills/example-skill",
  "contentHash": "64-lowercase-hex-character-content-sha256",
  "metadataHash": "64-lowercase-hex-character-metadata-sha256",
  "approvalReference": "apr-example-skill-1-0-0",
  "approvedTargetAgents": ["copilot"],
  "validationEvidence": ["node --test skill-engine/test/skill-engine.test.mjs"],
  "releaseTimestamp": "2026-12-06T00:00:00Z",
  "lifecycleStatus": "released"
}
```

## Milestone 5 persistent review

The local record store and CLI are described in [GOVERNANCE.md](GOVERNANCE.md). Read-only commands are available through the existing CLI:

```text
node skill-engine/src/cli.mjs skills review
node skill-engine/src/cli.mjs skills request list
node skill-engine/src/cli.mjs skills approval list
node skill-engine/src/cli.mjs skills approval inspect <apr-id>
node skill-engine/src/cli.mjs skills approval validate <apr-id>
node skill-engine/src/cli.mjs skills release list
node skill-engine/src/cli.mjs skills release inspect <rel-id>
node skill-engine/src/cli.mjs skills release validate <rel-id>
```

The store is `skill-engine/governance/v1/{requests,approvals,releases,events}/`. Records use versioned schemas, stable IDs, deterministic envelope hashes, and no-overwrite atomic creation for pending requests. Approval/release records are only read and validated; owner identity is not enforceable in this local environment, so their authorization is labeled `unverified-local-claim`. No approval, rejection, revocation, release creation, installation, or publishing command is exposed. Codex remains untested.

Persisted approval decisions use `approval-record.v2.schema.json`; v2 adds a request reference and canonical metadata hash while preserving the original v1 schema contract.

With an empty store, `node skill-engine/src/cli.mjs skills review` returns a read-only JSON summary with zero request/approval/release/event counts, `ownerAuthorization: "not-configured"`, and all privileged actions disabled. `skills approval validate` and `skills release validate` return nonzero when records are missing, malformed, expired, revoked/suspended, out of scope, or inconsistent with canonical content/metadata. Even a structurally and hash-valid record is not authenticated and cannot authorize distribution.

## Milestone 6 owner-trust design

[GOVERNANCE.md](GOVERNANCE.md) summarizes the proposed owner-held authorization boundary and disabled operations. Historical owner-decision records are not included in the public distribution. M7 later added read-only verification; M8 limitations are below. The security test plan is [OWNER-TRUST-SECURITY-TEST-PLAN.md](OWNER-TRUST-SECURITY-TEST-PLAN.md).

## Milestone 7 trust registry and verification foundation

This milestone adds strict trust-registry validation and read-only Ed25519 authorization verification. It adds no private-key or signing command and does not generate credentials or change the proposed Milestone 3 pilot.

Implemented modules:

- `src/trust-registry.mjs`: strict registry schema/lifecycle/history validation, JCS, key derivation, pinned-root registry verification, and checkpoint/rollback state.
- `src/trust-verification.mjs`: exact authorization payload validation, Ed25519 detached signature verification, domain separation, key permission/lifecycle checks, and hash/time checks.
- `src/trust-store.mjs`: regular-file-only read support for an optional repository registry.
- `schema/owner-trust-registry.v1.schema.json`
- `schema/owner-authorization-payload.v1.schema.json`

Read-only trust status is available with:

```text
node skill-engine/src/cli.mjs skills trust status [--root <directory>]
```

The status command reports repository state only. It never accepts or creates a trust pin. M7 verification requires a separately provided pin and minimum sequence; merely reading a repository registry does not establish trust. An absent or corrupted registry remains fail-closed.

## Milestone 8 trust-bootstrap and key-custody foundation

`src/trust-bootstrap.mjs` adds provider-injected functions for explicit genesis bootstrap, owner-authorized root recovery, registry-chain verification against an independently retained sequence/digest checkpoint, and atomic checkpoint advancement. The functions have no default provider or CLI path; absent, malformed, below-checkpoint, skipped, substituted, or unconfirmed trust evidence fails closed. Recovery requires an explicit owner-confirmation provider and preserves the existing checkpoint by requiring the next sequence and prior digest.

`src/key-custody.mjs` defines separate approval, release, and publishing key purposes and validates the shape of an external private-key provider. The trust registry allows exactly one active key for each operational purpose. This is not a production key provider: it does not generate or store private keys, and provider-shape checks do not prove authentication, non-exportability, or secure custody. Tests use ephemeral Ed25519 keys and isolated temporary state files.

No trust-pin or checkpoint provider is implemented or installed. No real owner fingerprint was established, no registry was bootstrapped, and no Windows 11 DPAPI, ACL, Credential Manager, CNG, TPM, smart-card, or hardware-backed behavior was implemented or tested. Local deletion or replacement can still erase local rollback evidence; only a genuinely independent, protected provider can preserve it. Offline verification also cannot know about a newer revocation it has not received.

Approval, rejection, revocation, suspension, release creation, publishing authorization/execution, installation, migration, synchronization, automatic updates, and rollback execution remain disabled. The repository registry remains untrusted by presence; read-only status does not activate trust.

## Milestone 12 owner decision proposals and isolated validation

M12 adds owner-review proposals for Ed25519 versus a separately versioned ECDSA P-256 alternative, an initial Windows 11-only support boundary, exact-operation owner authorization, checkpoint quorum/freshness, and recovery. No decision is approved by these documents. Production trust/provider selection remains on hold.

`test/m12-security-validation.test.mjs` independently exercises simulated exact-operation authorization, nonce/expiry/one-use behavior, 2-of-3 witness quorum and continuity, stale-checkpoint rejection, and recovery continuity with ephemeral in-memory keys; it passed 10/10. The simulated witnesses and custodians are separate test key pairs in one process, not independent external operators. These tests do not activate or authorize governance and do not prove production identity, durable replay protection, hardware custody, freshness, recovery, or external review. Historical M12 owner-decision reports are not included in the public distribution.

## Milestone 13 owner decisions and scoped roadmap

M13 prepares five explicit owner decisions, an implementation authorization matrix, provider options, a core-engine parallel roadmap, production security prerequisites, and exit criteria. The documents are proposals for owner review; all five decisions remain `PENDING_OWNER_DECISION`. M13 does not implement a provider, select production trust, create credentials or roots, or authorize a privileged operation. Production security remains **HOLD**.

Core product work such as read-only discovery, metadata/provenance validation, security scanning, conflict reporting, proposal preparation, and synthetic-fixture planning can be scoped independently of production trust. Any real project write, provider prototype, production implementation, trust enrollment, governance operation, publishing, installation, synchronization, update, or rollback requires its own authorization. Historical M13 owner-decision reports are not included in the public distribution; production security remains **HOLD**.

## Milestone 14 core lifecycle

`src/lifecycle.mjs` provides read-only, non-production helpers for candidate discovery, proposal preparation, deterministic validation, exact simulated approval binding, temporary distribution planning, update planning, and rollback-plan preparation. It does not write canonical skills, activate governance, install packages, publish releases, or execute updates or rollbacks.

`test/m14-lifecycle.test.mjs` covers proposal separation, secret and unsafe-content rejection, duplicate/conflict flags, hash binding, version substitution, update transitions, target compatibility, interruption-safe planning, and rollback rejection. The complete skill-engine suite passed 82/82 tests.

M14 reports are:

- [M14-END-TO-END-WORKFLOW-REPORT.md](../M14-END-TO-END-WORKFLOW-REPORT.md)
- [M14-SKILL-DISCOVERY-VALIDATION.md](../M14-SKILL-DISCOVERY-VALIDATION.md)
- [M14-PROPOSAL-AND-GOVERNANCE-SIMULATION.md](../M14-PROPOSAL-AND-GOVERNANCE-SIMULATION.md)
- [M14-COPILOT-INTEGRATION-VALIDATION.md](../M14-COPILOT-INTEGRATION-VALIDATION.md)
- [M14-VERSION-UPDATE-VALIDATION.md](../M14-VERSION-UPDATE-VALIDATION.md)
- [M14-ROLLBACK-VALIDATION.md](../M14-ROLLBACK-VALIDATION.md)
- [M14-SECURITY-AND-PROVENANCE-REPORT.md](../M14-SECURITY-AND-PROVENANCE-REPORT.md)
- [M14-IMPLEMENTATION-GAPS.md](../M14-IMPLEMENTATION-GAPS.md)

## Release validation evidence lifecycle

The release integrity manifest contains the distribution inventory and hashes only. It does not contain validation results or a success-shaped candidate status. Run the fixed validation allowlist with `node scripts/run-release-validation.mjs --phase pre-commit --output <absolute-path>` before a commit for diagnostic evidence; this artifact is not publication evidence.

After an independently authorized release commit, run `node scripts/run-release-validation.mjs --phase post-commit --output <absolute-path>` from a clean working tree. The JSON artifact is written outside the repository and binds the commit, working-tree and dependency fingerprints, release payload fingerprint, toolchain, fixed command allowlist, actual exit codes, and captured stdout/stderr bytes with recomputed hashes. Verify it with `node scripts/run-release-validation.mjs --verify <absolute-path>` or `node scripts/generate-release-integrity.mjs --check --evidence-artifact <absolute-path>`. Verification checks artifact structure and binding, then reruns the fixed validation commands and requires matching statuses and test totals. The integrity generator's ordinary `--check` validates only the payload inventory and does not declare release readiness.

External JSON evidence is unsigned and does not independently authenticate historical output provenance. The verifier checks its binding and structure, then reruns the fixed validation allowlist; only that fresh process execution is the local validation gate. Remote CI provenance, owner release authorization, and publication remain separate. Pre-commit results cannot satisfy post-commit verification, and no command commits or publishes.
