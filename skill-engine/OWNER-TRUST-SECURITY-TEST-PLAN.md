# Owner Trust and Signing Security Test Plan

**Status:** M8 focused test plan and observed provider-contract coverage; production provider gates remain open.  
**Public design summary:** [Skill approval and release governance](GOVERNANCE.md)  
**Scope:** Trust registry, Ed25519 authorization records, owner confirmation, Windows key custody, and fail-closed governance.

All cryptographic test keys must be ephemeral, test-only fixtures generated inside isolated test runs. They must never authorize real records, be committed, logged, copied to agent context, or reused as production keys. This plan creates no keys.

## Exit gate

Do not enable approval, release creation, publication, or installation based only on unit tests. The future implementation must pass the focused tests below, the existing skill-engine and repository suites, Windows 11 key-storage checks, a security review, and explicit owner approval of the tested implementation/version. Any test that cannot run on its target platform is reported as unverified, not passed.

## Test cases

| Area | Test and measurable expected result |
|---|---|
| Owner bootstrap | Bootstrap is possible only for a valid signed genesis registry when an external fingerprint confirmation exactly matches and the atomic independent state provider is empty. A missing/mismatched confirmation, substituted root, or pre-existing anchor is rejected without changing state. |
| Trust-root recovery | Recovery requires an explicit authorization response bound to the current fingerprint, replacement fingerprint, sequence, and checkpoint digest. It rejects missing/incorrect authorization, a same-root replacement, stale/sequence-reset registry, incorrect predecessor, and failed compare-and-replace. Recovery cannot reset the checkpoint. |
| Independent checkpoint | Read-only verification requires an independent pin/checkpoint provider, validates exact sequence and predecessor links, and advances only with a compare-and-swap bound to the prior full trust state. Missing evidence, rollback, skipped sequences, duplicate-sequence substitution, and provider races fail closed. |
| Key purpose and provider contract | Approval, release, and publishing keys have distinct roles and exactly one matching action. Cross-purpose or combined permissions and multiple active keys for one purpose are rejected. The provider contract exposes generation/public-key/sign/destroy methods and no private-key-export method; interface validation is not proof of provider security. |
| Canonical serialization | Reordered JSON object properties produce identical RFC 8785 bytes/signatures. Duplicate property names, unknown fields, malformed UTF-8/JSON, invalid timestamps, and non-canonical field values are rejected before verification. Set-valued `targetAgents` is normalized to the specified order; duplicate targets are rejected. |
| Domain separation | A valid approval signature verifies only as `skill-approval`; changing type or action to release/publish fails. Each payload type requires its exact additional fields and rejects fields belonging only to another type. |
| Signature integrity | Correct Ed25519 test signature verifies. One-byte changes to signature, record ID, skill ID, version, either hash, request reference, scope, targets, risk, action, key ID, issued time, or expiry all fail. Wrong key, unknown key, wrong algorithm, malformed base64url, wrong signature length, and empty signature fail closed. |
| Hash binding | A changed skill file, path, file inventory, metadata provenance, description, compatibility, capability, dependency, risk, or version changes the relevant digest or signed field and makes authorization invalid. Changes only to excluded mutable `approval`, `content`, or `lifecycleStatus` do not change the proposed immutable metadata projection, while scope/targets/risk remain independently bound. |
| Registry trust | Correct registry signature and predecessor chain validate only under the pinned root. Tampered registry, missing pin, substituted root, duplicate key ID/fingerprint, invalid public key length, invalid role/action pairing, unknown schema version, and unknown fields are rejected. |
| Key lifecycle | Pending/not-yet-active, retired-for-new-signing, expired, and revoked keys cannot create new signatures. Retired keys verify eligible historical records only within the recorded validity interval. Compromised keys fail according to the compromise-effective policy; uncertain compromise invalidates all signatures from that key pending reapproval. |
| Rotation race | A stale registry sequence is rejected. Conflicting or duplicate active decisions for a request fail. Registry activation/retirement transitions do not permit an unconfigured overlap or accept a stale signer after cutoff. Root replacement requires the specified cross-signature and external pin update; compromised-root replacement requires trust reset. |
| Expiry and trusted time | Expired approval/publish records fail; publication expiry is mandatory and capped at 24 hours; future `issuedAt` beyond the configured clock tolerance fails. Invalid or unavailable trusted time fails closed for time-sensitive operations. Test the policy for clock rollback and daylight/offset timestamps. |
| Replay/idempotency | Reusing an authorization ID or publishing authorization fails. Replaying a publish token after successful consumption fails across concurrent requests. Replaying the same signed approval for a different request, skill, version, scope, agent, or action fails. |
| Concurrent decision writes | Run concurrent requests against one pending request. Exactly one distinct approval transaction commits; all others observe a consumed request and fail without leaving a partial record. Inject a process crash around staging/commit and verify no success-shaped partial state. |
| Revocation freshness and repository rollback | Restoring an older repository registry or record snapshot below the independently stored minimum sequence is rejected. A stale registry beyond its configured freshness bound cannot authorize approval, release, publish, or install. A new revocation prevents use even if the historical signature remains cryptographically valid. |
| Windows DPAPI and ACL | On supported Windows 11 test accounts, a current-user DPAPI blob is decryptable only under its intended user context; a second user cannot decrypt it; machine-wide protection is not used. Verify ACLs on key file and parent directory exclude unrelated users. Report admin/same-user malware limitations; do not claim TPM protection. |
| Windows key exposure | Inspect stdout/stderr, logs, environment capture, crash/test output, process arguments, repository tree, and agent-visible messages: none contains plaintext private key or unlock secret. The signer returns only public identifiers/signatures and requires a separately confirmed owner action. |
| Recovery | Restore a test-only trust root from each documented protected backup in an isolated environment, verify registry continuity, and prove that missing/corrupt root backup blocks authorization pending explicit trust reset. No production key is used. |
| Malicious content boundary | A valid signature over a test skill with unsafe instructions does not cause the verifier to report the skill as safe or bypass content review, capability review, host permission checks, or installation consent. |
| Command and state boundary | Before implementation acceptance, unsupported approve/reject/revoke/suspend/release/publish/sign/verify/install/update/migrate commands return nonzero and do not mutate the store or canonical pilot. Request creation remains request-only. |
| Documentation/sample hygiene | Search test output, fixtures, and repository files for production key material or credentials. Samples use obvious non-verifying placeholders and cannot pass verification. |

## Required validation sequence after implementation

1. Run targeted canonicalization, signature, registry, key lifecycle, and governance tests.
2. Run `node --test skill-engine/test/trust-registry.test.mjs` and `node --test skill-engine/test/skill-engine.test.mjs`; preserve existing expectations that CLI owner authorization is unverified and privileged actions remain disabled.
3. Run Windows-specific DPAPI/ACL tests on a disposable Windows 11 test account; test other supported OSes separately before claiming cross-platform support.
4. Run `npm test`, `npm run check`, and `npm run validate`; record skips and the exact implementation revision.
5. Conduct a security review of the signer/verifier boundary, key lifecycle, parser/canonicalizer, registry freshness, concurrency behavior, and installer/publisher integration.
6. Verify all disabled commands remain disabled unless each is explicitly included in the owner-approved implementation scope and every corresponding gate passes.

M8 focused tests exercise the provider contracts with ephemeral Ed25519 keys and isolated temporary files. They do not test a real owner-confirmation provider, persistent independent checkpoint service, recovery authorization, private-key storage backend, or Windows 11 custody. Passing these tests would establish only the named in-process behavior; it would not prove immunity to compromised owner devices, malicious but authorized skills, stale offline revocation data, or host-specific agent behavior.
