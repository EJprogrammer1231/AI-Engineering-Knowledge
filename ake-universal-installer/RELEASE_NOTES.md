# AKE Universal Installer v1.0.0

The first AKE Universal Installer release adds a small, local CLI for selecting a source checkout and optional project target without opening either path.

## Included

- Syntax-only Connect selection with `CONNECT_SELECTED`.
- Explicit dependency and host status fields that remain fail-closed when approval evidence is missing.
- No cloning, file reads/writes, dependency installation, package execution, server startup, or network access.
- Node.js 22 or newer; CI targets LTS lines 22, 24, and 26. No runtime dependencies.

## Install and run

Download or clone the Agent Knowledge Engine repository, then run:

```powershell
node ake-universal-installer/src/cli.mjs connect --source "C:\work\agent-knowledge-engine"
```

For a POSIX path:

```sh
node ake-universal-installer/src/cli.mjs connect --source /work/agent-knowledge-engine
```

An optional target can be selected with `--target`. Selection confirms only that the supplied absolute path syntax is accepted; it does not verify existence or checkout identity.

## Limits

Dependency preflight returns `PREFLIGHT_INCOMPLETE` with `DEPENDENCIES_UNKNOWN` until an approved inventory, predicate, and read boundary are supplied. A requested host preview returns `PREFLIGHT_INCOMPLETE` with `HOST_CONFIG_UNSUPPORTED` until its independent boundary is approved. These operations do not read files in this release.

V1 does not establish path identity, race safety, cross-account isolation, runtime connectivity, server startup, tool visibility, or functional integration.
