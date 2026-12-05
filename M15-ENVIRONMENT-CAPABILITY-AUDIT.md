# M15 - Environment and Capability Audit

**Audit date:** 2026-12-06

## Observed environment

| Check | Observed result |
|---|---|
| Visual Studio Code | Available: `1.149.0` |
| VS Code commit | `fd90a6deb021003d28f232fd2199a70348aa3d28` |
| Architecture | `x64` |
| GitHub Copilot extension | Not listed by `code --list-extensions --show-versions` |
| Copilot build/version | Not available |
| GitHub Copilot Agent Mode | Not verified |
| Authentication state | Not verified; no sign-in or credential operation performed |
| Other agent extensions | OpenAI ChatGPT `26.1201.41126` and Codex-related extensions are installed |

## Exact command

```powershell
code --version
code --list-extensions --show-versions
Get-ChildItem "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe"
```

## Result

The actual GitHub Copilot integration is **BLOCKED / NOT VERIFIED**. The environment does not expose an identifiable GitHub Copilot extension or build. No Agent Mode availability or authenticated-host state is claimed.

No extension installation, update, sign-in, credential entry, global setting change, workspace-trust change, or security-setting change was performed.

