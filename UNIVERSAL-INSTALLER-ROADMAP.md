# Universal Installer Roadmap

> Historical roadmap, superseded for current setup. The current implementation and observed limitations are recorded in [UNIVERSAL-INSTALLER-AUDIT-REPORT.md](UNIVERSAL-INSTALLER-AUDIT-REPORT.md). Use the repository [README](README.md) for supported commands.

Status values: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `PASSED`, `PASSED_WITH_DOCUMENTED_LIMITATIONS`.

## Phase 0 - Requirements and Architecture
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Objective: finalize the current requirements and three-layer architecture.
- Exit evidence: this roadmap and the architecture, flow, agent, security, and acceptance documents in this repository.
- Limitation: owner approval is still required before implementation outside the read-only audit scope.

## Phase 1 - Complete Repository Audit
- Status: `PASSED_WITH_DOCUMENTED_LIMITATIONS`
- Objective: establish an evidence-based baseline.
- Exit evidence: `UNIVERSAL-INSTALLER-AUDIT-REPORT.md`.
- Limitation: live agent and Windows host integration remain unavailable or unverified.

## Phase 2 - Global Installation Engine
- Status: `NOT_STARTED`
- Implement: PowerShell bootstrap, immutable release acquisition, integrity validation, global runtime layout, global CLI shim, PATH registration, manifest, repair, rollback, and `ai-skills --version`.
- Owner gate: approve the release artifact source and code-signing/trust policy.

## Phase 3 - Interactive Project Setup
- Status: `NOT_STARTED`
- Reuse: existing `setupWorkspace` and `connectProject` safety checks.
- Implement: `ai-skills setup`, current-directory detection, project-location prompts, non-interactive automation, and duplicate/registry handling.

## Phase 4 - Intelligent Project Detection
- Status: `NOT_STARTED`
- Reuse: Project Bootstrap detection and `plan-bootstrap` confidence behavior.
- Implement: project metadata, language/framework/package/build detection, low-confidence confirmation, and monorepo-ready design.

## Phase 5 - Project-Local Knowledge Installation
- Status: `NOT_STARTED`
- Reuse: copy-missing and `writeMissing` preservation behavior.
- Implement: manifests, provenance, conflict reporting, backups, validation, and rollback.

## Phase 6 - Agent Discovery and Connection
- Status: `NOT_STARTED`
- Reuse: modular `discoverAgents` and `verifyAgents` modules.
- Implement: explicit adapter contract, Codex-first MCP configuration, tool discovery, knowledge-access probes, and status distinctions.

## Phase 7 - Project Context and Agent Intelligence
- Status: `NOT_STARTED`
- Implement: safe `AGENTS.md` updates, project context isolation, relevant skill discovery, and live coding-task verification.

## Phase 8 - Knowledge Update, Sync, and Recovery
- Status: `NOT_STARTED`
- Reuse: Knowledge Updater evidence gates and guarded Universal Installer sync.
- Implement: update preview, conflict handling, interruption recovery, audit logs, approval, publish separation, and rollback.

## Phase 9 - Lifecycle Commands
- Status: `NOT_STARTED`
- Implement: `setup`, `connect`, `detect`, `agents`, `doctor`, `status`, `update`, `sync`, `repair`, `disconnect`, and `uninstall` under one CLI.

## Phase 10 - Security and Reliability
- Status: `NOT_STARTED`
- Implement: integrity manifests, atomic transactions, symlink hardening, secret filtering, permission checks, and failure-injection tests.

## Phase 11 - Real-World Windows Validation
- Status: `NOT_STARTED`
- Owner gate: execute on a clean Windows host with named prerequisites and agents.

## Phase 12 - Release and Continuous Improvement
- Status: `NOT_STARTED`
- No publication or push is authorized by this audit.
