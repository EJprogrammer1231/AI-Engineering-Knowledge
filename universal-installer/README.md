# Universal Installer

The installer creates a project and a project-local `AI-SKILLS/` knowledge copy without overwriting existing project files.

## First-time setup

```powershell
node src/cli.mjs setup --workspace C:\work --project-name demo --knowledge-source C:\AI-SKILLS-PUBLIC-CANDIDATE --confirm
```

The command creates:

- `<workspace>\<project-name>\`
- `<workspace>\<project-name>\AI-SKILLS\`
- Project guidance only when the target files do not already exist.
- Optional adapter guidance for agents detected on the machine.

## Subsequent-project setup

```powershell
node src/cli.mjs connect --target C:\work\demo --knowledge-source C:\AI-SKILLS-PUBLIC-CANDIDATE --confirm
```

Existing sibling knowledge files are preserved.

## Agent discovery and verification

```powershell
node src/cli.mjs discover
node src/cli.mjs verify
```

Discovery is evidence of command/configuration presence. Verification only reports that a resolved command passed a harmless version probe. Repository guidance files do not prove live agent behavior.

## Guarded synchronization

```powershell
node src/cli.mjs sync-plan --source C:\project\AI-SKILLS --target C:\central-ai-skills --candidates 01-universal-skills/example.md
node src/cli.mjs sync-apply --source C:\project\AI-SKILLS --target C:\central-ai-skills --candidates 01-universal-skills/example.md --authorize
node src/cli.mjs sync-rollback --target C:\central-ai-skills --commit <sha> --authorize
node src/cli.mjs sync-push --target C:\central-ai-skills --remote origin --branch main --authorize
node src/cli.mjs sync-verify --target C:\central-ai-skills --commit <sha>
```

Synchronization is disabled without `--authorize`, accepts only canonical Markdown paths, rejects credential/private-data patterns, preserves existing files until approval, and supports Git commit and rollback operations as explicit actions.
