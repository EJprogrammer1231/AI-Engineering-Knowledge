# M14 - Copilot Integration Validation

## Package generation

The existing Copilot adapter generated an isolated package for `read-only-change-review`:

- Action: created
- Target: `.github/skills/read-only-change-review`
- Source version: `0.1.0`
- Source content hash: `c2a98971daf9ce7ce25032a3e01a86f08b4cd53881c7c529755f962d7d505b2a`
- Transformation: none

The adapter test suite also passed idempotence, managed-marker integrity, unmanaged-target refusal, alternate-copy conflict, and corruption tests.

## Distribution package cleanup

The M14 CLI package check used a temporary directory and removed it after generation.

## Actual host evidence

Observed VS Code version/build:

- Version: `1.149.0`
- Commit: `fd90a6deb021003d28f232fd2199a70348aa3d28`
- Architecture: `x64`

`code --list-extensions --show-versions` did not return a GitHub Copilot extension/build. Therefore M14 did not verify actual Copilot Agent Mode discovery or invocation.

## Claims boundary

Package generation proves packaging behavior only. Existing M3 evidence is preserved and may describe one earlier isolated invocation, but M14 makes no broader host or universal compatibility claim.
