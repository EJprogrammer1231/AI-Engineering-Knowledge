# M22 Security Claims Review

**Status:** PASS_WITH_LIMITATIONS

## Trust implementation boundary

The Windows provider prototype is explicitly software-test custody. It implements Ed25519 software keys, a Windows DPAPI wrapping experiment, public-key verification, and a test-only provider identity.

The implementation does not claim hardware backing. Its capabilities accurately mark software exportability and hardware backing false. DPAPI protection is profile-bound and lacks operation-bound owner confirmation. Automatic trust bootstrap is blocked without explicit independent owner fingerprint confirmation and independent trust state.

## Authorization and fail-closed behavior

Trust verification rejects malformed registries, duplicate keys, mismatch between public keys and fingerprints, rollback, expired authorization, revoked or compromised keys, mismatched purposes, and missing independent trust state. Key-custody validation rejects providers that expose private-key export.

Production security remains HOLD. No silent key generation or credential collection is part of the public-distribution path. The prototype must not be represented as production Windows CNG/TPM custody.

## Host integration claims

M14/M15 reports accurately separate package-generation and implementation evidence from live Copilot discovery and invocation. M15 records that no usable GitHub Copilot extension/build was available. Codex and Claude live integration remains deferred.

## Benchmark claims

The benchmark is a lexical, measured retrieval baseline. It records separate dataset and implementation hashes, disables semantic provider calls, and reports a coverage probe separately. Its aggregate metrics are measured for six scored categories and the one coverage gap is excluded from ranking.

The token-efficiency report makes no success or savings claim. It distinguishes unavailable agent tokens, local Ollama prompt/evaluation measurements, character-based estimates, and historical event evidence.
