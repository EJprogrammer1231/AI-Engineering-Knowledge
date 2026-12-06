# M23 Release Integrity Validation

## Observed commands

- `npm run integrity`: PASS; generated 174 required and 40 optional public classifications.
- `npm run integrity -- --check`: PASS; 241 hashed public inventory entries plus the integrity manifest itself excluded by policy.

## Integrity conclusion

The ROADMAP mismatch was corrected by regenerating actual SHA-256 and size values through the existing generator. No hash was fabricated manually.

## Pending validation

The dirty worktree still requires aggregate tests and checks. Clean-clone reproducibility will only be claimed after the exact commit is created and tested from a fresh clone.
