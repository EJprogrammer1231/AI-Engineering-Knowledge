# Skill approval and release governance

## Local v1 owner authorization boundary

The repository owner is the only authority permitted to approve, reject, revoke, suspend, release, or authorize publication of a shared skill. Owner authority must be established by the repository's out-of-band ownership and review process, not by a name supplied to this CLI.

This local environment has no configured owner signing key, signature verifier, trusted identity provider, or protected approval service. A local process cannot reliably distinguish the owner from another person who can edit the worktree. A username, environment variable, command-line argument, `approverIdentity`, `ownerAuthorizationRef`, or editable JSON field is only a claim and is not authentication. Repository filesystem permissions constrain local access but do not establish which human made a change; anyone with write access or administrator access can alter the files.

Therefore v1 exposes only request creation and read-only review/list/inspect/validate commands. It has no approve, reject, revoke, suspend, release-creation, or publishing command. `ownerAuthorizationRef` is retained as an auditable reference field for a future owner-controlled workflow, but this implementation does not validate the reference or treat it as proof. Approval and release records loaded from disk are reported as `unverified-local-claim`; they cannot authorize distribution or publishing. A successful schema/hash check is not cryptographic owner authentication.

An approval request records the requester and request time, but neither proves the requester's identity nor changes skill approval status. `requestReference` associates a later decision with one exact request; the request's `requester` is still an unauthenticated claim, so the CLI cannot associate it with a verified owner. Approval scope is limited to `baseline`, `host-limited`, or `project-local` (never `none`); project-local approval requires a project reference. Scope and requested agents are validated for exact identity and non-expansion when a decision record is reviewed. Content and metadata hashes must still match the canonical source. Revocation, suspension, and expiration are fail-closed review conditions; unsigned event records are not proof of who issued them, and a detected event blocks validation rather than enabling a privileged action.

## Milestone 6 owner-trust architecture (proposed, not implemented)

Historical owner-trust architecture records are not included in the public distribution. This section summarizes the boundary; the public test gates are in [OWNER-TRUST-SECURITY-TEST-PLAN.md](OWNER-TRUST-SECURITY-TEST-PLAN.md). The proposed design discusses Ed25519 detached signatures, RFC 8785 canonical JSON, a separately pinned owner trust root, action-scoped operational keys, signed registry history, and Windows user-scoped DPAPI protection when a verified non-exportable provider is unavailable. These remain future design choices, not current features or approved keys.

The current `skill-engine/governance/v1/` store remains unchanged. Its SHA-256 envelope digest is recomputable and is not a signature, MAC, trusted timestamp, append-only log, or rollback defense. Existing approval v2 metadata hashes cover raw `skill.json` bytes; they must not be silently reinterpreted under the future immutable metadata-projection rule. No registry exists at `skill-engine/governance/trust/v1/`.

### Operations that remain disabled

Until a separate implementation is approved and passes the security test plan:

- Trust-key creation, registry bootstrap/update, key activation/rotation/revocation, signature creation, and signature verification are not implemented.
- Approval/rejection/revocation/suspension decisions, signed release creation, and publication authorization/execution remain unavailable.
- A structurally valid local approval/release record cannot authorize distribution or publishing. `preparePublishing()` remains preview-only.
- Installation, synchronization, update, uninstall, rollback, migration, and automatic update checks are outside the current governance CLI and were not enabled by this architecture work.
- The existing `package-copilot` command can write a managed package to a caller-supplied workspace; it is not an approval/release/publish operation and was not run for Milestone 6.

Current request creation and read-only review/list/inspect/validate commands remain available. Request creation records a pending request only. No approval record was changed or created, and no canonical skill was approved or migrated.

Until implementation, humans must use the repository's existing out-of-band owner process to evaluate any external authorization. The local CLI cannot establish who made a change and must continue to label local approval/release claims unverified.

## Persistent store

The repository-relative store is `skill-engine/governance/v1/`:

```text
requests/<req-id>.json
approvals/<apr-id>.json
releases/<rel-id>.json
events/<evt-id>.json
```

Each file is a versioned envelope containing `storeVersion`, `recordType`, `recordId`, the record payload, and a SHA-256 digest of deterministic canonical JSON for the envelope payload. The payload is checked against its versioned JSON Schema. Files are immutable by ID: request creation stages a complete file in the same directory and atomically links it into place, refusing duplicates. Reads reject malformed JSON, unknown/non-JSON entries, symlinks, mismatched paths/IDs, invalid schemas, and envelope hash mismatches. Approval and release inspection additionally compares recorded content/metadata hashes and approval/request/scope relationships against the current canonical source.

The digest detects accidental or uncoordinated edits when the digest is not also changed. It is not a digital signature, MAC, append-only guarantee, or protection against a local writer who can recompute hashes. Files are preserved as history; this milestone implements no record replacement or deletion. A missing store is treated as empty and read-only commands do not create it.

`approval-request.v1.schema.json`, `approval-record.v2.schema.json`, `release-manifest.v1.schema.json`, and `governance-event.v1.schema.json` define the persisted payloads. The Milestone 4 `approval-record.v1.schema.json` remains available for its prior in-memory contract; the persistent store requires v2 to bind a request and metadata hash. Request and event records are not approval decisions. Schema scope/agent fields constrain reviewed records but do not authenticate them.

## Review commands

Run from the repository root:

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

All commands are read-only except the library-level `createApprovalRequest()` API. That API records a pending request only; it cannot approve it. `--root <directory>` selects another repository for inspection and does not grant authority. A successful structural/hash validation never means that owner authority was authenticated, the skill is approved for the current host, or distribution is allowed. Codex remains untested.

## Milestone 7 trust foundation

Milestone 7 adds read-only trust-registry and Ed25519 verification libraries. It does not add private-key custody, signing commands, trust bootstrap, approval creation, release creation, publishing, installation, synchronization, or automatic updates.

The registry schema is `schema/owner-trust-registry.v1.schema.json` and the authorization schema is `schema/owner-authorization-payload.v1.schema.json`. Registry and authorization JSON must reject duplicate keys, unknown fields, unsupported algorithms, malformed public keys/signatures, invalid permissions, lifecycle inconsistencies, and non-canonical authorization payload forms.

Ed25519 signatures use the Node.js vetted crypto implementation. Authorization bytes use RFC 8785 JCS from `canonicalize` and domain separation:

```text
AI-SKILLS-TRUST-REGISTRY\0v1\0 || JCS(registry-body)
AI-SKILLS-OWNER-AUTHORIZATION\0v1\0 || authorizationType || 0x00 || JCS(payload)
```

The optional repository registry path is `skill-engine/governance/trust/v1/registry.json`. It is not trusted by its presence. The owner must establish an independent trust pin containing the expected Ed25519 key ID, public-key fingerprint, and public-key bytes out of band. Repository files, usernames, environment variables, CLI flags, and process state must never create or replace that pin.

Trust-root replacement or lost-root recovery requires explicit owner trust-reset authorization and independent re-verification of a new fingerprint. Until that process is performed, the verifier returns a fail-closed bootstrap state. No private key is generated or stored by this milestone.

Rollback protection compares the independently supplied minimum sequence and protected checkpoint digest. An older sequence, duplicate sequence with different content, missing predecessor, invalid predecessor digest, or missing trust pin is rejected. This protection does not cover deleted local state unless an independently trusted checkpoint remains outside the repository.

## Milestone 8 bootstrap and custody foundation

`src/trust-bootstrap.mjs` adds library-only provider-injected primitives. `bootstrapTrustRoot()` requires a signed genesis registry, an independently confirmed exact fingerprint, and an atomic trust-state provider that initializes both the trust pin and registry checkpoint only if no prior state exists. It refuses to overwrite an existing anchor. `recoverTrustRoot()` requires a separate owner authorization callback bound to the prior anchor and checkpoint, independent verification of the replacement fingerprint, and a replacement-root-signed next registry sequence whose predecessor digest matches the retained checkpoint.

`verifyRegistryWithIndependentState()` requires externally retained pin/checkpoint state, verifies every registry link after that checkpoint, and advances the checkpoint through a provider compare-and-swap bound to the full prior state. It rejects missing checkpoint evidence, rollback, skipped sequences, same-sequence content substitution, chain mismatches, and failed checkpoint updates. `TrustCheckpoint` remains an in-memory utility and is not an independent persistent checkpoint.

`src/key-custody.mjs` defines the private-key provider interface and separate approval (`skill.approve`), release (`skill.release`), and publishing (`skill.publish`) purposes. Trust-registry validation permits only one active key per purpose and rejects cross-purpose permissions. The provider interface has no implementation; shape validation does not establish that a provider is owner-controlled or keeps keys non-exportable.

No OS-backed state or private-key provider, fingerprint-confirmation UI, recovery credential, test-account ACL, DPAPI integration, or hardware-key integration exists. Provider callbacks and test doubles are trusted assumptions, not proof of owner identity. Repository-local deletion or replacement remains possible if the future independent state provider is absent or compromised; offline clients cannot detect a newer registry/revocation not provided to them. No production key or root is present.

All privileged operations remain disabled. These primitives are not exposed by the CLI and cannot approve, reject, revoke, suspend, create releases, publish, install, migrate, synchronize, update, or execute rollback. A successful provider-injected test does not authorize production trust activation.
