# M16 - Developer Onboarding

## npm-managed components

- Node.js 20+ dependencies.
- npm 9+ workspace linking.
- Knowledge Updater.
- Universal Installer.
- Project Bootstrap.
- Intelligence Engine.
- Repository CLIs and tests.

## Required external tools

- Git.
- Node.js and npm.
- A supported Windows or other command environment.

## Optional integrations

| Integration | State |
|---|---|
| Visual Studio Code | VS Code `1.149.0` observed |
| GitHub Copilot | No Copilot extension/build identified; live discovery/invocation NOT VERIFIED |
| Agent Mode | NOT VERIFIED |
| Codex | Executable unavailable on PATH; live compatibility NOT VERIFIED |
| Claude | Executable unavailable on PATH; live compatibility NOT VERIFIED |
| Ollama | Executable/API observed; integration status limited |
| Ollama models | Two local models observed; npm does not download them |
| MCP | Workspace config exists; host discovery is not verified |

## Dirty-candidate smoke tests

- `npm run search -- "responsive overflow evidence"` returned source-backed results.
- `npm run brain -- status` ran successfully.
- `npm run ollama -- status` reached the loopback API.
- `npm run bootstrap -- --help` returned usage.

These checks do not prove clean-clone reproducibility or live coding-agent integration.

