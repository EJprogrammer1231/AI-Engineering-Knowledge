# M14 - Security and Provenance Report

## Static checks

M14 validates proposal structure, credential-like strings, private-key markers, AWS-style key patterns, shell-pipe execution, PowerShell invocation, privilege-bypass wording, provenance presence, exact hashes, and lifecycle separation.

## Provenance

The synthetic candidate records a synthetic source and repository-authored provenance. No external source was copied and no private project fact was included.

## Safety limitations

Static tests cannot prove that arbitrary instructions are safe. They do not execute skill content, authenticate a reviewer, establish cryptographic approval, or validate a live host runtime.

No privileged operation, credential creation, real key custody, global VS Code configuration, or production trust state was created.
