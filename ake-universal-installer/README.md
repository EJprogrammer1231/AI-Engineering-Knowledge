# AKE Universal Installer

AKE Universal Installer v1 provides a local CLI for selecting an existing checkout and reporting whether requested preflight work is available. It does not clone, configure, install, or connect to a host.

## What it does

- Accepts an absolute source checkout path and an optional absolute target path.
- Reports `CONNECT_SELECTED` after syntactic validation only. The paths are not checked for existence or checkout identity.
- Reports dependency status as `DEPENDENCIES_UNKNOWN` until an approved inventory, predicate, and read boundary exist.
- Fails a requested dependency preflight closed with `PREFLIGHT_INCOMPLETE` and no project-file access.
- Fails a requested host preview closed with `HOST_CONFIG_UNSUPPORTED` and no host-file access.
- Never invokes npm, package scripts, project code, a server, the network, or host configuration.

## Requirements

- Node.js 22 or newer. CI targets the maintained LTS release lines 22, 24, and 26; only Node 24.21.0 was available for the local run. See the [official Node.js release schedule](https://github.com/nodejs/Release#release-schedule).
- Node.js path support for Windows and POSIX. The CLI accepts absolute Windows drive or UNC paths and absolute POSIX paths without resolving them. The local test run was on Windows; the committed CI matrix targets Ubuntu.

No npm dependencies are required. The accepted Fig strategy (`@diaryx/fig@7.0.0` and `@diaryx/fig-toml@7.0.0`) is reserved for a future adapter; these packages are not declared or installed by v1.

## Quick start

From the repository root:

```powershell
node ake-universal-installer/src/cli.mjs connect --source "C:\work\agent-knowledge-engine"
```

Or from this directory:

```powershell
npm run connect -- --source "C:\work\agent-knowledge-engine" --target "C:\work\my-project"
```

The selected path does not need to exist. A successful selection prints JSON similar to:

```json
{
  "selectionStatus": "CONNECT_SELECTED",
  "sourcePath": "C:\\work\\agent-knowledge-engine",
  "targetPath": null,
  "preflightStatus": null,
  "dependencyStatus": "DEPENDENCIES_UNKNOWN",
  "hostStatus": "HOST_CONFIG_NOT_REQUESTED"
}
```

The CLI exits with code `0` for selection. Invalid input and requested but unavailable inspections exit with code `2`.

## Dependency preflight

Requesting `--preflight` currently returns `PREFLIGHT_INCOMPLETE` with `DEPENDENCIES_UNKNOWN`. The planning record does not specify an approved dependency inventory and static predicate or a dependency-specific read boundary. The CLI therefore reads no checkout files and cannot report `DEPENDENCIES_VALID`, `DEPENDENCIES_MISSING`, `DEPENDENCIES_PARTIAL`, or `DEPENDENCY_MISMATCH`.

Even after a future boundary is approved, preflight must remain static. It must not invoke npm, npx, package scripts, project code, dependency resolution, or network access. A future `DEPENDENCIES_VALID` result could only describe the approved structural/version predicate; it would not establish runtime behavior, package authenticity, malware absence, snapshot consistency, or execution safety.

## Host configuration

`--host codex|copilot|claude|all` requests a preview. V1 has no approved host-specific read boundary, so the result is `PREFLIGHT_INCOMPLETE` and `HOST_CONFIG_UNSUPPORTED`; no host file is opened. Without `--host`, the result is `HOST_CONFIG_NOT_REQUESTED` and no access occurs. Global/user configuration and instruction files are never inspected.

## Security model and limitations

V1 only validates path syntax. It does not establish that a path exists, is a checkout, has stable filesystem identity, or is protected against replacement. It makes no claims of race safety, cross-account isolation, atomicity, or crash safety. It performs no filesystem mutation, package execution, installation, server startup, or functional host verification.

The statuses `CONNECTED`, `SERVER_STARTED`, `TOOLS_VISIBLE`, and `FUNCTIONALLY_VERIFIED` are not emitted by this CLI. Each would require separate evidence from a future capability.

## Development and tests

```sh
npm test
npm run check
```

The package uses only Node.js built-ins. Tests cover path syntax, nonexistent-path selection semantics, unsupported preflight behavior, and separation from later-stage statuses.

## Troubleshooting

- **“`--source` must be an absolute path.”** Pass a drive-rooted or UNC path on Windows, or a `/`-rooted path on POSIX.
- **The command returns `PREFLIGHT_INCOMPLETE`.** This is expected while the dependency inventory, predicate, or requested host read boundary remains unapproved. The CLI does not inspect files to guess.
- **The command exits with code 2.** Input was invalid or a requested inspection is unavailable. Read the JSON result for the specific status when one was produced.

## Contribution, license, and release

Contributions follow the repository's [contribution guide](../CONTRIBUTING.md). This package is distributed under the repository's [MIT license](../LICENSE). See the [release notes](RELEASE_NOTES.md) and [changelog](CHANGELOG.md).

## Engineering references

Implementation choices were informed by:

- [Superpowers](https://github.com/obra/superpowers): requirements-first work, test-first behavior changes, and verification before completion.
- [Ponytail](https://github.com/DietrichGebert/ponytail): keep the implementation small, prefer existing platform facilities, and avoid unnecessary dependencies.
- [Fastify examples](https://github.com/fastify/example): readable, focused modules and tests for the main behavior; Fastify itself was not needed.
- [GitHub Actions Node.js starter workflow](https://github.com/actions/starter-workflows/blob/main/ci/node.js.yml): test supported Node.js versions in CI.
- [OSV-Scanner](https://github.com/google/osv-scanner): distinguish static package metadata from package execution and vulnerability matching; no scanner is bundled or invoked.
- [GitHub repository best practices](https://docs.github.com/en/repositories/creating-and-managing-repositories/best-practices-for-repositories): clear README, licensing, contribution, security, and release information.

No reference implementation code was copied into this package.
