# Security

Please report security issues privately to the repository owner using GitHub's security reporting feature when available. Do not include credentials or private project data in public issues.

`install` creates only the selected project-local instruction files after displaying a preview and receiving explicit confirmation. It refuses existing selected files and uses exclusive create-only file opens. It rejects Windows UNC/device target paths and symbolic-link/junction directories in the project path and selected `.github` directory. It does not read project source files, host configuration, global settings, or MCP configuration.

The installer does not establish race safety, cross-account isolation, atomic multi-file installation, or crash safety. Another process may change a target path during setup. A failure after one file is created can leave that file in place; the installer reports it and does not delete or roll back project data. Use a trusted local project folder and review the preview.

`connect` remains syntax-only path selection and does not inspect selected files. Dependency preflight and host configuration preview report unavailable status until their independent read boundaries and required evidence are defined. Neither setup nor path selection verifies that an AI agent is installed, discovers generated instructions in every client, or follows those instructions.
