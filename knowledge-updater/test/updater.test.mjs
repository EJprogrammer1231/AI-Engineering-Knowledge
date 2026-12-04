import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createUpdater } from "../src/updater.mjs";
import { captureCopilotEvent } from "../src/adapters/copilot.mjs";
import { captureCodexEvent } from "../src/adapters/codex.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "skills-updater-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "01-universal-skills"), { recursive: true });
  await writeFile(path.join(root, "01-universal-skills", "testing.md"), "# Testing and Verification\n\nUse deterministic checks and record the observed result.\n", "utf8");
  return { root, updater: createUpdater(root) };
}
const good = { lesson: "When a workspace lacks Git metadata, preserve the inspected baseline before making broad changes. Record excluded generated files and compare file counts so recovery has a reproducible source of truth.", targetPath: "01-universal-skills/testing.md", sectionHeading: "Verified workspace recovery practice", appliesTo: ["Local workspace recovery when Git metadata is unavailable and files are being migrated."], evidence: ["A synthetic fixture models a workspace without Git metadata and asserts that baseline file counts are recorded for recovery."], verification: [{ command: "node --test updater.test.mjs", result: "passed: synthetic updater assertions" }], classification: { category: "reusable_engineering", scope: "cross_project", rationale: "This recovery practice applies to unrelated workspaces where Git metadata is unavailable and a reproducible baseline is needed." }, sessionId: "test-session-01", changedFiles: ["knowledge-updater/src/updater.mjs"] };
const syntheticCredentialCanary = `ghp_${"A".repeat(24)}`;
const providerEvent = (provider, overrides = {}) => ({ schemaVersion: 1, provider, eventId: `event-${provider}-1`, observedAt: "2026-12-03T00:00:00.000Z", sessionId: "session-1", activity: { kind: "completed-task", summary: "A verified task." }, changedFiles: good.changedFiles, candidate: { ...good, ...overrides } });
const candidateFor = (lesson, overrides = {}) => ({
  ...good,
  lesson,
  evidence: [`Disposable fixture assertion covers this submitted principle: ${lesson}`],
  verification: [{ command: "node --test fixture", result: "passed: isolated relationship check" }],
  appliesTo: ["Use this only in the isolated relationship-evaluation fixture."],
  ...overrides
});
async function writeKnowledge(root, relative, content) {
  const file = path.join(root, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
  return file;
}

test("indexes canonical Markdown and retrieves relevant documents", async (t) => {
  const { updater } = await fixture(t);
  assert.equal(await updater.rebuildIndex(), 1);
  assert.equal((await updater.search("deterministic verification checks"))[0].path, "01-universal-skills/testing.md");
});
test("indexes Agent Skills for search without allowing updater publication into them", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, ".agents/skills/web-responsive-design/SKILL.md", "---\nname: web-responsive-design\n---\n\nResponsive layouts need content-driven breakpoints and testing for tables and dialogs.\n");
  assert.equal(await updater.rebuildIndex(), 2);
  assert.equal((await updater.search("responsive layouts content-driven breakpoints tables dialogs"))[0].path, ".agents/skills/web-responsive-design/SKILL.md");
  await assert.rejects(updater.capture({ ...good, targetPath: ".agents/skills/web-responsive-design/SKILL.md" }), /approved knowledge category/);
});
test("refreshes retrieval when canonical Markdown changes", async (t) => {
  const { updater, root } = await fixture(t);
  await updater.rebuildIndex();
  await writeFile(path.join(root, "01-universal-skills", "testing.md"), "# Testing and Verification\n\nA unique canary phrase describes idempotent ledger reconciliation for safe replay.\n", "utf8");
  assert.equal((await updater.search("idempotent ledger reconciliation"))[0].path, "01-universal-skills/testing.md");
});
test("rejects lessons without useful evidence and verification", async (t) => {
  const { updater } = await fixture(t);
  await assert.rejects(updater.capture({ ...good, evidence: [], verification: [] }), /Rejected/);
});
test("rejects lessons that are not supported by supplied evidence", async (t) => {
  const { updater } = await fixture(t);
  const unsupported = "A distributed database should always use quantum indexes for every query. This will make all systems faster and remove the need to profile real workloads.";
  await assert.rejects(updater.capture({ ...good, lesson: unsupported }), /do not substantively support/);
});
test("rejects credential-like knowledge before writing it", async (t) => {
  const { updater } = await fixture(t);
  await assert.rejects(updater.capture({ ...good, lesson: `${good.lesson} The access_token=${syntheticCredentialCanary} should remain private.` }), /credential, secret/);
});
test("applies qualified knowledge with provenance and rolls it back safely", async (t) => {
  const { updater, root } = await fixture(t);
  const result = await updater.capture(good);
  assert.equal(result.status, "applied");
  const file = await readFile(path.join(root, good.targetPath), "utf8");
  assert.doesNotMatch(file, /session test-session-01|Evidence:|Verification:/);
  const record = JSON.parse(await readFile(path.join(root, result.history.replace(/before\.md$/, "record.json")), "utf8"));
  assert.equal(record.sessionId, "test-session-01");
  assert.equal(record.classification.category, "reusable_engineering");
  assert.equal((await updater.rollback(result.updateId)).status, "rolled-back");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /workspace migration practice/);
});
test("refuses rollback after a later edit", async (t) => {
  const { updater, root } = await fixture(t);
  const result = await updater.capture(good);
  await writeFile(path.join(root, good.targetPath), `${await readFile(path.join(root, good.targetPath), "utf8")}\nLater edit.\n`);
  await assert.rejects(updater.rollback(result.updateId), /changed again/);
});
test("Copilot and Codex adapters share the evaluator and block cross-provider duplicates", async (t) => {
  const { updater } = await fixture(t);
  const first = await captureCopilotEvent(updater, providerEvent("copilot"));
  assert.equal(first.status, "applied");
  assert.equal(first.provider, "copilot");
  const second = await captureCodexEvent(updater, providerEvent("codex"));
  assert.equal(second.status, "duplicate");
});
test("provider event reports missing support as insufficient evidence", async (t) => {
  const { updater } = await fixture(t);
  const event = providerEvent("codex", { evidence: [], verification: [] });
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "insufficient-evidence");
  assert.equal((await readFile(path.join(updater.root, good.targetPath), "utf8")).includes(good.lesson), false);
});
test("explicit Contoso-only customer rule is rejected from shared publishing", async (t) => {
  const { updater, root } = await fixture(t);
  const event = providerEvent("codex", {
    lesson: "For Contoso only, approve invoice delivery after the operator enters the blue account code. This is a customer business rule and must remain inside that account workflow.",
    sectionHeading: "Contoso-only invoice rule",
    appliesTo: ["The Contoso customer project and its account workflow only."],
    classification: { category: "customer_requirement", scope: "customer", rationale: "This is a contract-specific business requirement for one named customer and has no cross-project application." }
  });
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "rejected");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /Contoso|invoice delivery/);
});
test("explicit project business rules are rejected even with substantial evidence", async (t) => {
  const { updater, root } = await fixture(t);
  const event = providerEvent("codex", {
    lesson: "For the Atlas migration project, require the finance lead to approve every import over ten thousand dollars. Keep this temporary business rule limited to that project's release process.",
    sectionHeading: "Atlas project import approval",
    appliesTo: ["The Atlas migration project release process only."],
    classification: { category: "project_business_rule", scope: "project", rationale: "This approval threshold is project-specific business logic and is not a reusable engineering principle." }
  });
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "rejected");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /Atlas|ten thousand dollars/);
});
test("a different fictional organization policy is rejected", async (t) => {
  const { updater, root } = await fixture(t);
  const event = providerEvent("codex", {
    lesson: "Fabrikam employees must retain approval records for seven years under its internal governance policy. This rule applies only to that organization and its regulated operations.",
    sectionHeading: "Fabrikam retention policy",
    appliesTo: ["Fabrikam organization employees and its internal governance process only."],
    classification: { category: "organization_policy", scope: "organization", rationale: "The retention period is an organization policy defined for one fictional company's governance obligations." }
  });
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "rejected");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /Fabrikam|seven years/);
});
test("generic engineering lessons can proceed when evidence is project-specific but not published", async (t) => {
  const { updater, root } = await fixture(t);
  const event = providerEvent("codex", {
    evidence: ["The Contoso migration incident showed that preserving the inspected baseline and recording excluded generated dependencies enabled recovery after a failed copy."],
  });
  event.changedFiles = ["contoso/migration/recovery.mjs"];
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "applied");
  const published = await readFile(path.join(root, good.targetPath), "utf8");
  assert.match(published, /preserve the inspected baseline/);
  assert.doesNotMatch(published, /Contoso|contoso|changed files|Evidence:|Verification:/);
  const record = await readFile(path.join(root, result.history.replace(/before\.md$/, "record.json")), "utf8");
  assert.match(record, /"evidenceCount": 1/);
  assert.doesNotMatch(record, /The Contoso migration incident|passed: 5 tests/);
});
test("unclassified provider knowledge is insufficient evidence", async (t) => {
  const { updater, root } = await fixture(t);
  const event = providerEvent("codex");
  delete event.candidate.classification;
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "insufficient-evidence");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /workspace migration practice/);
});
test("legacy direct capture cannot bypass scope classification", async (t) => {
  const { updater, root } = await fixture(t);
  const { classification, ...unclassified } = good;
  await assert.rejects(updater.capture(unclassified), /Insufficient evidence: Declare the knowledge category/);
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /workspace migration practice/);
});
test("specific language is rejected even when mislabeled as cross-project engineering", async (t) => {
  const { updater, root } = await fixture(t);
  const event = providerEvent("codex", {
    lesson: "For Acme-only, require the customer success director to approve subscription refunds over five hundred dollars. This is the billing workflow for that named account and applies nowhere else.",
    sectionHeading: "Acme-only billing workflow",
    appliesTo: ["Acme-only account refund approvals."],
    classification: { category: "reusable_engineering", scope: "cross_project", rationale: "The submitter claims this is reusable across unrelated systems, although the supplied text carries a narrower scope." }
  });
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "rejected");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /Acme|five hundred dollars/);
});
test("temporary implementation decisions are rejected", async (t) => {
  const { updater, root } = await fixture(t);
  const event = providerEvent("codex", {
    lesson: "For this release, temporarily skip the normal invoice reconciliation step to unblock a delayed migration. Revisit the decision after launch because it is a short-term workaround, not a stable engineering rule.",
    sectionHeading: "Temporary invoice migration workaround",
    appliesTo: ["One release migration only while the team resolves the delayed import."],
    classification: { category: "temporary_implementation_decision", scope: "temporary", rationale: "This is a time-limited implementation workaround that should expire after the release migration." }
  });
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "rejected");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /Temporary invoice migration/);
});
test("all publishing fixtures are isolated under the operating-system temp directory", async (t) => {
  const { root } = await fixture(t);
  assert.notEqual(path.resolve(root), path.resolve(process.cwd()));
  assert.equal(path.resolve(root).startsWith(path.resolve(os.tmpdir())), true);
});
test("provider adapters reject events that claim another provider", async (t) => {
  const { updater } = await fixture(t);
  await assert.rejects(captureCodexEvent(updater, providerEvent("copilot")), /expected provider codex/);
});
test("provider capture rejects secrets in provenance fields", async (t) => {
  const { updater } = await fixture(t);
  const event = providerEvent("codex");
  event.changedFiles = [`src/access_token=${syntheticCredentialCanary}.mjs`];
  const result = await captureCodexEvent(updater, event);
  assert.equal(result.status, "rejected");
  assert.doesNotMatch(await readFile(path.join(updater.root, good.targetPath), "utf8"), /workspace migration practice/);
});
test("shared evaluator holds directly opposed guidance for human review", async (t) => {
  const { updater } = await fixture(t);
  const initial = await captureCopilotEvent(updater, providerEvent("copilot"));
  assert.equal(initial.status, "applied");
  const conflictLesson = good.lesson.replace("preserve the inspected baseline", "do not preserve the inspected baseline");
  const result = await captureCodexEvent(updater, providerEvent("codex", { lesson: conflictLesson }));
  assert.equal(result.status, "conflict");
});

test("the previously missed weakly matched opposite retry guidance is held as a conflict", async (t) => {
  const { updater, root } = await fixture(t);
  const seed = "When retry budget is exhausted, the client should stop retrying and return a terminal error to the caller immediately.";
  const weakOpposite = "When retry budget is exhausted, the client should not stop retrying and not return a terminal error to the caller immediately. Continue issuing attempts indefinitely, even after the configured budget expires, and withhold a terminal response until the retry operation eventually succeeds or the surrounding process is stopped.";
  await writeKnowledge(root, good.targetPath, `# Retry Guidance\n\n## Conflict Seed\n\n${seed}\n`);
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(weakOpposite), targetPath: good.targetPath }));
  assert.equal(result.status, "conflict");
  assert.equal(result.targetPath, good.targetPath);
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /Continue issuing attempts indefinitely/);
});

test("different wording with opposite retention actions is held as a direct contradiction", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Request Replay\n\n## Timeout handling\n\nRetain the original request key across retry attempts and reuse the same key after a timeout.\n");
  const lesson = "Discard the original request key after a timeout and calculate a fresh key for later retries. Keep the retry record available so support can trace which request was replayed.";
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(lesson), targetPath: good.targetPath }));
  assert.equal(result.status, "conflict");
});

test("synonym paraphrase of the same principle is classified as a duplicate", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Request Replay\n\n## Token stability\n\nPreserve idempotency tokens across retry attempts and reuse the same token after failures.\n");
  const lesson = "Retain idempotency tokens across retry attempts and reuse the same token after failures. Continue using that key for the original request when recording the outcome.";
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(lesson), targetPath: good.targetPath }));
  assert.equal(result.status, "duplicate");
  assert.equal(result.targetPath, good.targetPath);
});

test("opposite logging guidance remains compatible when explicit environments are disjoint", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Logging\n\n## Production diagnostics\n\nIn production deployments, allow verbose request logging only for incident response.\n\n- Applies to: production deployments.\n");
  const lesson = "In local development, prohibit verbose request logging and keep diagnostic output short during debugging. This limits unnecessary log volume while still letting developers inspect application failures.";
  const candidate = candidateFor(lesson, { appliesTo: ["Local development and debug builds only."] });
  const result = await captureCodexEvent(updater, providerEvent("codex", candidate));
  assert.equal(result.status, "applied");
});

test("partial contradiction in one clause is held even when another clause agrees", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Request Replay\n\n## Retry record\n\nPreserve the original request key and retain the timeout counter before retrying.\n");
  const lesson = "Preserve the original request key, but remove the timeout counter before retrying. This keeps the replay identifier stable while changing the timing record used by later diagnostics.";
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(lesson), targetPath: good.targetPath }));
  assert.equal(result.status, "conflict");
});

test("compatible implementation examples with different wording remain publishable", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Recovery Records\n\n## Traceability\n\nWhen recovering a failed operation, record its retry outcome so later operators can understand the recovery path.\n");
  const lesson = "For a retry recovery workflow, add the outcome to an audit record and include a run identifier. Keeping the identifier beside the result lets operators trace recovery across logs.";
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(lesson), targetPath: good.targetPath }));
  assert.equal(result.status, "applied");
});

test("explicitly supported supersession is held for human review, never auto-replaced", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Connection Pooling\n\n## Shared destinations\n\nFor connection pooling, reuse idle connections across requests while pool limits remain available.\n");
  const lesson = "This guidance supersedes the earlier connection pooling rule. Keep pooling enabled across requests that share a stable destination, and record the configured pool limit for capacity review.";
  const candidate = candidateFor(lesson, {
    evidence: [`${good.targetPath}## Shared destinations documents the earlier guidance; isolated verification confirmed this superseding proposal is ready for human review.`]
  });
  const result = await captureCodexEvent(updater, providerEvent("codex", candidate));
  assert.equal(result.status, "conflict");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /supersedes the earlier/);
});

test("supersession without a reference to the existing knowledge is insufficient evidence", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Connection Pooling\n\n## Shared destinations\n\nFor connection pooling, reuse idle connections across requests while pool limits remain available.\n");
  const lesson = "This guidance supersedes the earlier connection pooling rule. Keep pooling enabled across requests that share a stable destination, and record the configured pool limit for capacity review.";
  const result = await captureCodexEvent(updater, providerEvent("codex", {
    ...candidateFor(lesson),
    targetPath: good.targetPath,
    evidence: ["A recent isolated check supports this new connection pooling guidance, but it does not identify the existing rule or provide a supersession record."]
  }));
  assert.equal(result.status, "insufficient-evidence");
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /supersedes the earlier/);
});

test("uncertain conditions around an opposing action are held as insufficient evidence", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Request Replay\n\n## Timeout key\n\nAfter a timeout, preserve the idempotency key for the retried request.\n");
  const lesson = "Depending on the retry state, replace the idempotency key after a timeout in some cases. The caller needs a specific and verified condition for choosing a replacement before this guidance can safely be applied.";
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(lesson), targetPath: good.targetPath }));
  assert.equal(result.status, "insufficient-evidence");
});

test("project-specific opposite guidance is rejected before the relationship check", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Invoice Workflow\n\n## Approval\n\nFor fictional Northstar Harbor, preserve the blue approval state until the finance lead signs the invoice.\n");
  const lesson = "For fictional Northstar Harbor, remove the blue approval state before the finance lead signs the invoice. This rule applies to that fictional invoice workflow and remains local to that project.";
  const candidate = candidateFor(lesson, {
    targetPath: good.targetPath,
    appliesTo: ["Fictional Northstar Harbor invoice workflow only."],
    classification: { category: "project_business_rule", scope: "project", rationale: "This is a fictional project-specific business rule and does not apply across projects." }
  });
  const result = await captureCodexEvent(updater, providerEvent("codex", candidate));
  assert.equal(result.status, "rejected");
});

test("conflicts across multiple existing skills prevent publication", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, "01-universal-skills/retries.md", "# Retry behavior\n\n## Request identity\n\nPreserve the idempotency key across retries after a timeout.\n");
  await writeKnowledge(root, "03-technology-adapters/networking.md", "# Network retries\n\n## Request identity\n\nKeep the same idempotency key for every retry after a timeout.\n");
  const lesson = "Replace the idempotency key after a timeout before issuing a retry. Generate a new request identity for each attempt so each retry is distinguishable in the audit trail.";
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(lesson), targetPath: good.targetPath }));
  assert.equal(result.status, "conflict");
  assert.match(result.targetPath, /01-universal-skills\/retries\.md|03-technology-adapters\/networking\.md/);
  assert.doesNotMatch(await readFile(path.join(root, good.targetPath), "utf8"), /Replace the idempotency key/);
});

test("unrelated knowledge remains publishable and rollback restores the exact snapshot", async (t) => {
  const { updater, root } = await fixture(t);
  await writeKnowledge(root, good.targetPath, "# Request Replay\n\n## Identity\n\nPreserve the idempotency key across retries after a timeout.\n");
  const lesson = "When collecting image metadata, record the source dimensions and color profile before generating thumbnails. Store the inspection result beside the asset identifier so later processing can reproduce the same conversion.";
  const result = await captureCodexEvent(updater, providerEvent("codex", { ...candidateFor(lesson), targetPath: good.targetPath }));
  assert.equal(result.status, "applied");
  const file = path.join(root, good.targetPath);
  const published = await readFile(file, "utf8");
  assert.match(published, /Preserve the idempotency key/);
  assert.match(published, /When collecting image metadata/);
  const historyDir = path.join(root, path.dirname(result.history));
  const snapshot = await readFile(path.join(historyDir, "before.md"), "utf8");
  assert.equal(snapshot, "# Request Replay\n\n## Identity\n\nPreserve the idempotency key across retries after a timeout.\n");
  assert.equal((await updater.rollback(result.updateId)).status, "rolled-back");
  assert.equal(await readFile(file, "utf8"), snapshot);
});
