# Testing and Verification

## Test pyramid
Use focused unit tests for business logic, integration tests for component boundaries and data flows, and end-to-end tests for critical user journeys. Add contract, accessibility, performance, and security tests when justified.

## Before testing
Understand existing scripts and environment. Do not run destructive tests against production. Use safe test data and isolated environments.

## Report
For each check, record exact command or method, whether it actually ran, pass/fail/blocked, relevant output, and known limitations. A successful build does not prove business correctness. A skipped test is not a pass.

## Change review
Check acceptance criteria, edge cases, regressions, migrations, error handling, authorization, observability, and rollback.

## File integrity across platforms

Declare an integrity representation for every manifest entry and calculate both size and hash from the same representation in the generator and verifier. For known UTF-8 text, canonicalize only the version-control line-ending conversion (such as CRLF to LF); retain exact raw-byte checks for binary or unclassified files, and fail closed on missing entries, invalid text encoding, and any content mismatch.

- Applies to: Git-managed distribution or installation workflows that validate text and binary files with manifest sizes and hashes across operating systems.
