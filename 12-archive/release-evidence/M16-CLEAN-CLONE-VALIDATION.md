# M16 - Clean Clone Validation

## Exact revision

Remote `main` and local HEAD both resolved to:

`4aabad73d690ba00c807f85aa42c94c84e1d4696`

An isolated Git clone of the remote succeeded and checked out that exact SHA.

## Clean baseline

The clone contained no inherited:

- `node_modules`
- `.ai-skills-brain`
- `.knowledge-updater`
- local credentials
- local governance or trust state

## Install result

```powershell
npm install
```

Result:

- Exit code `-4058`
- `ENOENT`
- The clone could not read `package.json`

## Revision boundaries

| Source | State |
|---|---|
| Remote `main` | Exact clone succeeds; root package.json absent |
| Local committed HEAD | Same SHA; root package.json absent |
| Dirty candidate worktree | Package manifests and M16 evidence exist only as uncommitted/untracked content |
| Future release candidate | Not available; requires a separately authorized release commit/ref |

A copied dirty workspace was not represented as a clean Git clone.

