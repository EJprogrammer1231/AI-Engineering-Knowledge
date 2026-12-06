# M17 - Public Release Safety Report

## Scope and limitation

This is a bounded local review of the selected files in the candidate distribution manifest, package metadata, ignore rules, and prior provenance records. It is not a comprehensive secret scanner, independent security audit, legal opinion, or release approval.

## Findings by classification

### Verified safe within inspected scope

- A local pattern scan of selected candidate files found no private-key block, common cloud/GitHub/API-key token pattern, or absolute user-home path.
- No selected path or lockfile entry is named for MOPA; no MOPA package or dependency is present. MOPA mentions in the safety reports are exclusion-policy references only.
- `node_modules/`, local brain/updater runtime indexes, and build/cache output are excluded from the release inventory.
- No production key, trust root, or production trust-state artifact was generated or changed by M17.
- The five previously approved Codex-only skill files and their approval record were already modified/untracked at task start. M17 did not edit those files or the approval record; their approval scope remains Codex-compatible agents only.
- Nine inventory entries reference local brain/updater runtime files; all are classified `EXCLUDE_PRIVATE_OR_RUNTIME` and none are in the release-integrity inventory.
- One first-party skill-engine pilot, `skill-library/skills/read-only-change-review/`, is included as engine sample content while its metadata explicitly says `proposed` and `approval.scope: none`. It is not one of the approved `.agents/skills/` entries and is not placed in a host discovery directory.

These are observed results of a limited scan and inventory review, not a guarantee that no sensitive material exists.

### Requires owner review

- The owner’s authorship and licensing statement for original repository material has not been independently proven file by file.
- The repository MIT license does not establish redistribution rights for third-party content. Review retained examples, research, diagrams, assets, fonts, source excerpts, and any material with uncertain provenance against applicable terms.
- The five Codex-only skills document upstream research boundaries, but the available review is not an independent rights or similarity analysis. Confirm the stated no-copy provenance and all attribution/rights boundaries before publication.
- Reconfirm approval and file hashes for the protected five skills before release; M17 preserved their pre-existing worktree state and did not broaden their host scope.
- Decide whether to retain the proposed/unapproved `read-only-change-review` engine pilot in the public distribution. Its presence is disclosed, but it is not an approved skill and must not be presented or installed as one.

No legal clearance is claimed.

### Must be excluded

- Secret/private material, machine-local runtime data, credentials, private project context, downloaded models/embeddings, `.git`, `node_modules`, and build output are not part of the public distribution.
- MOPA materials and dependencies are excluded. None were identified in selected files or dependency declarations.
- The real-agent evaluation experiments remain excluded from product workspaces and distribution functionality.
- No unapproved skill was added to an approved host-discovery path. The proposed `read-only-change-review` engine sample remains included in source distribution pending owner review; no approval or promotion is implied. Production trust state remains excluded.

### Cannot be determined from available evidence

- Whether every third-party work or owner claim has sufficient rights for public distribution.
- Whether a compatible Copilot, Codex, or Claude host will discover or execute the included integrations.
- Whether an independently run secret/provenance review would find issues beyond the limited patterns and files inspected.
- Whether the uncommitted candidate will be preserved exactly in a future authorized commit.

## Release risk

No known critical credential or MOPA exposure was found in the selected candidate files by the bounded checks above. Public release remains blocked by clean-clone reproducibility and owner-review items for rights/provenance; production security remains **HOLD**.
