# M14 - Version and Update Validation

## Implemented plan behavior

The update planner returns a proposal or rejection. It does not write, install, synchronize, or update files.

It detects:

- Identical versions
- Valid newer versions
- Modified content with unchanged version
- Version downgrade
- Metadata-only modification
- Incompatible target-agent changes
- Invalid provenance
- Unsafe or malicious updates
- Interrupted preparation as a prepare-only workflow with no automatic replacement

The test suite verifies identical, downgrade, metadata-only, incompatible-target, and unsafe cases.
