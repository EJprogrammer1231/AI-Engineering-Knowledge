# Security and Safety Specification

## Authorization Boundaries

- Global installation changes require local owner action.
- Project setup must require explicit confirmation for writes.
- Agent configuration must require explicit authorization.
- Knowledge synchronization must require `--authorize`.
- Publishing and pushing are separate operations.
- No protected Git operation, publication, or release is authorized by this audit.

## Filesystem Safety

- Reject relative, UNC, traversal, drive-relative, and filesystem-root targets.
- Inspect symlinks and reject symlinked managed paths.
- Use exclusive creation where possible.
- Preserve existing files unless an owner explicitly approves replacement.
- Back up managed files before approved updates.
- Limit project copies to eligible knowledge and project instruction files.
- Never delete unmanaged files during disconnect or uninstall.

## Privacy and Integrity

- Reject credential and private-data patterns in synchronization candidates.
- Never upload ordinary project source or private project context automatically.
- Never include project secrets in logs or reports.
- Verify release archives, checksums, and versioned release manifests.
- Record provenance and a recoverable transaction state.

## Failure Recovery

Required recovery behavior includes interrupted downloads, failed writes, invalid configuration, missing agents, conflicts, modified managed files, rollback failure, and incomplete global installation.

## Known Windows Limitation

Symlink and junction tests can be skipped or fail under account policy when the platform denies link creation. This is recorded as platform limitation, not passing security evidence.
