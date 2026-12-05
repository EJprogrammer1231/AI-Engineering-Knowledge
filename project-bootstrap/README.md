# AI-SKILLS Project Bootstrap

The Project Bootstrap utility creates a small set of repository-owned guidance files in an existing local project directory. It classifies project metadata conservatively, produces a reviewable plan, and only creates `README.md`, `AGENTS.md`, and `.gitignore` files that do not already exist. It does not build, install, run, or modify the application's code.

## Requirements and setup

- Node.js 20 or newer.
- Install once from the AI-SKILLS repository root with `npm install`; this package is part of the root workspace. Do not run a separate package-local install.
- No package installation is required. The utility uses Node.js built-ins and has no runtime dependencies.
- The selected project target must already exist and must be an absolute local directory path. UNC/network paths, traversal components, drive-relative paths, filesystem roots, and symlinked target components are rejected by the applicable commands.

Check the local runtime and test the utility with:

```text
node --version
npm test
npm run check
```

## Supported detection

| Detected type | Evidence used |
|---|---|
| `mern` | Production dependencies for React, Express, and MongoDB or Mongoose |
| `react-vite` | React with Vite dependency/configuration evidence |
| `node-express` | Express plus recognized backend entry point, configuration, or script evidence |
| `typescript` | TypeScript source/configuration/tooling evidence when no supported framework type is established |
| `javascript` | JavaScript source/module evidence when no more specific type is established |
| `ambiguous` | Conflicting or incomplete framework evidence |
| `unknown` | Insufficient evidence |

Detection reads bounded metadata and file/configuration names. It does not execute package scripts. It may conservatively report `ambiguous` or `unknown`; review its evidence before selecting a profile. A type label is not proof that a project is complete or operational.

## Commands

Run these examples from `project-bootstrap`. Replace the sample target with an existing disposable or intended project directory. Review the plan before applying it.

### Plan

```powershell
node .\src\cli.mjs plan --target 'C:\work\demo' --format json | Set-Content -NoNewline -Encoding utf8 .\demo-review.json
node .\src\cli.mjs plan --target 'C:\work\demo'
```

```cmd
node src\cli.mjs plan --target "C:\work\demo" --format json > demo-review.json
node src\cli.mjs apply --target "C:\work\demo" --plan-file demo-review.json --confirm
```

`plan` is read-only. It reports the detected type, evidence summary, Git boundary observations, warnings, and per-file `CREATE`, `SKIP_EXISTING`, or `BLOCKED` actions. It does not create a missing target or initialize Git. JSON output can be saved as the review artifact. The artifact contains target paths and project identity, so store it appropriately.

### Apply

```powershell
node .\src\cli.mjs apply --target 'C:\work\demo' --plan-file .\demo-review.json --confirm
```

The artifact must be for the exact target and match a fresh plan. If the target or plan has changed, generate and review another artifact. `--confirm` is required. For `unknown`, choose generic documentation explicitly with `--generic`. For `ambiguous`, select and confirm a profile, for example `--resolve generic --confirm-resolution`. Other supported resolution values are `javascript`, `typescript`, `react-vite`, `node-express`, and `mern`.

Apply uses exclusive create-only writes for the three approved filenames. Existing regular files are preserved byte-for-byte; unsafe objects such as a directory or symlink at an output path block creation. A concurrent change can still cause an outcome to differ from the initial plan. A partial failure is reported and successful files are not rolled back.

### Validate

```powershell
node .\src\cli.mjs validate --target 'C:\work\demo' --format json
```

Validation is read-only. It checks whether the three bootstrap files are readable regular files and reports unsupported checks. It does not run scripts, tests, builds, or application code, and does not prove application correctness, dependency health, or runtime behavior.

### Initialize Git

```powershell
node .\src\cli.mjs init-git --target 'C:\work\demo' --confirm --format json
```

Git initialization is separate from planning and applying and requires explicit confirmation. It refuses existing repository markers and detected bare repositories, including applicable ancestor boundaries. Detection failures block initialization. The command initializes only the selected target; it does not create a commit, configure a remote, push, or contact a network service. Planner Git-boundary detection is based on `.git` marker presence and does not validate Git metadata.

Get command syntax with:

```text
node src/cli.mjs --help
```

All commands require `--target <absolute-local-path>`. `plan` and `validate` accept `--format human|json`; `init-git` accepts the same format option. JSON mode emits machine-readable output to stdout. When JSON format is selected, command errors are emitted as a JSON object on stdout.

## Exit codes

| Code | Meaning |
|---:|---|
| `0` | Command succeeded; for apply this includes `SUCCEEDED` or `NO_CHANGES`; validate found no required-file errors |
| `1` | Validation found required-file errors |
| `2` | Invalid input, blocked operation, or required explicit project-type decision was not supplied |
| `3` | Unexpected command failure, failed apply, or failed Git initialization |
| `4` | Apply was partial: at least one output was created or preserved and another failed or was blocked |

For `plan`, an inconclusive but reviewable plan can return `0`; inspect its status and warnings. A blocked plan returns `2`.

## Safety and privacy

- The utility does not install dependencies, access the network, or execute project scripts.
- Plan evidence sanitizes recognized command evidence and omits arbitrary script command text. Error details are intentionally conservative.
- Review artifacts still include the target path, project name, and summarized evidence. Avoid sensitive directory names and do not treat an artifact as signed or trusted merely because it is JSON.
- Apply validates the artifact format, version, target identity, and equality with a fresh plan before writing.
- Output creation is exclusive and does not overwrite existing regular files.
- `init-git` invokes Git with argument arrays and shell execution disabled, removes `GIT_*` overrides from the child environment, and performs no commit or remote operation.
- Use temporary directories for tests. Never use the AI-SKILLS repository itself as a bootstrap target.

## MCP expectations

The utility has no MCP client or runtime MCP dependency. Its generated `AGENTS.md` template advises an assistant to use `aiSkillsKnowledge.search_knowledge` when that tool is available. This is optional assistant guidance; it does not configure MCP, verify host discovery, or copy the AI-SKILLS knowledge base into a target project.

## Troubleshooting

- **Absolute local path required:** provide a fully qualified path to an existing directory. Do not use a relative path, UNC path, drive-relative path, traversal component, or filesystem root.
- **Review artifact differs from plan:** inspect the current target, create a new plan artifact, review it, then apply that artifact.
- **Unknown or ambiguous type:** inspect the plan evidence. Use `--generic` for unknown detection, or `--resolve <type> --confirm-resolution` for ambiguous detection only after review.
- **Existing output preserved:** the tool will not replace it. Review it manually and leave it intact or move it yourself before generating a new plan.
- **Git initialization blocked:** inspect the target and its ancestors for repository boundaries. An inspection error is treated as uncertain and blocks initialization.
- **Partial apply:** read each output status. Successful files remain; resolve the failed path and make a new plan before retrying.
- **Validation failure:** repair missing or unsafe bootstrap files manually or rerun plan/apply after reviewing the target. Validation does not assess the application itself.

## Known limitations

- The dedicated `test/init-git.test.mjs` is not included while the provenance of one mock Git diagnostic remains unresolved. The included CLI and end-to-end tests still exercise confirmation, target boundaries, and initialization in temporary targets, but do not replace the withheld test's full coverage.

- Symlink runtime tests were skipped on Windows where link creation returned `EPERM`; source inspection does not establish full runtime protection. Fixed template paths may follow symlinks.
- Unreadable-file behavior has not been fully verified on Windows.
- Filesystem path checks retain TOCTOU race windows. Mapped drives and mounted network filesystems cannot be reliably identified with portable Node.js checks.
- Planner Git-boundary detection uses `.git` marker presence as an approximation; malformed marker files and empty marker directories can be misidentified. `init-git` adds read-only Git inspection, but worktree and submodule runtime coverage remains limited.
- Validator traversal test normalization has a coverage gap.
- PowerShell and CMD shell-level quoting has not been independently verified; the argument-based CLI tests do not establish every shell's parsing behavior.
- A validation result concerns only the managed bootstrap files and must not be interpreted as an application health check.
