import { createHash, randomUUID } from "node:crypto";
import { copyFile, lstat, mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { evaluateKnowledgeScope } from "./scope-policy.mjs";
import { compareKnowledge, extractKnowledgeUnits } from "./conflict-policy.mjs";

const INCLUDED_ROOTS = ["00-core", "01-universal-skills", "02-specialized-skills", "03-technology-adapters", "04-agent-adapters", "09-shared-knowledge", "10-workflows", "11-templates"];
const SEARCH_ROOTS = [...INCLUDED_ROOTS, ".agents/skills"];
const EXCLUDED_PARTS = new Set([".git", ".knowledge-updater", "node_modules", "12-archive", "dist", "build"]);
const SENSITIVE = /(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:api[_-]?key|secret|password|access[_-]?token)\s*[:=]\s*[^\s]{8,}|\b(?:sk|ghp|github_pat)_[A-Za-z0-9_]{20,})/i;
const PERSONAL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

const normalizeRelative = (value) => value.replaceAll("\\", "/").replace(/^\.\//, "");
const sha = (value) => createHash("sha256").update(value).digest("hex");
const tokenize = (value) => new Set((value.toLowerCase().match(/[a-z0-9][a-z0-9_-]{2,}/g) || []).filter((word) => !STOP_WORDS.has(word)));
const STOP_WORDS = new Set("the and for with from that this into when then than use using used are was were will should could would have has had not but can its their they them your after before into only each file files code work test tests verified result evidence lesson update existing knowledge markdown skill".split(" "));

export function createUpdater(knowledgeRoot) {
  const root = path.resolve(knowledgeRoot);
  const stateRoot = path.join(root, ".knowledge-updater");
  const indexPath = path.join(stateRoot, "index.json");
  const historyRoot = path.join(root, "12-archive", "knowledge-updater-history");
  const journalPath = path.join(historyRoot, "journal.jsonl");

  function resolveInside(relativePath) {
    const normalized = normalizeRelative(relativePath);
    if (path.posix.isAbsolute(normalized) || normalized.split("/").some((part) => part === ".." || EXCLUDED_PARTS.has(part))) {
      throw new Error("Path must stay inside canonical AI-SKILLS knowledge folders.");
    }
    const absolute = path.resolve(root, ...normalized.split("/"));
    if (!absolute.startsWith(`${root}${path.sep}`)) throw new Error("Path escapes the AI-SKILLS root.");
    return { normalized, absolute };
  }

  async function rejectSymlinkPath(normalized) {
    let current = root;
    for (const part of normalized.split("/")) {
      current = path.join(current, part);
      const info = await lstat(current);
      if (info.isSymbolicLink()) throw new Error("Rejected: symlink paths are not allowed for knowledge updates.");
    }
  }

  async function markdownFiles() {
    const files = [];
    async function walk(folder) {
      let entries;
      try { entries = await readdir(folder, { withFileTypes: true }); }
      catch (error) { if (error.code === "ENOENT") return; throw error; }
      for (const entry of entries) {
        if (entry.name.startsWith(".") || EXCLUDED_PARTS.has(entry.name)) continue;
        const absolute = path.join(folder, entry.name);
        if (entry.isDirectory()) await walk(absolute);
        else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) files.push(absolute);
      }
    }
    for (const directory of SEARCH_ROOTS) await walk(path.join(root, directory));
    return files.sort();
  }

  async function rebuildIndex() {
    const docs = [];
    for (const absolute of await markdownFiles()) {
      const content = await readFile(absolute, "utf8");
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      const headings = [...content.matchAll(/^#{1,3}\s+(.+)$/gm)].map((match) => match[1].trim());
      const firstText = content.split(/\r?\n/).find((line) => line.trim() && !line.trimStart().startsWith("#"))?.trim() || "";
      const info = await stat(absolute);
      docs.push({ path: relative, title: headings[0] || path.basename(relative, ".md"), headings, summary: firstText.slice(0, 300), hash: sha(content), size: info.size, mtimeMs: info.mtimeMs, content });
    }
    await mkdir(stateRoot, { recursive: true });
    await writeFile(indexPath, `${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), docs }, null, 2)}\n`, "utf8");
    return docs.length;
  }

  async function readIndex() {
    try {
      const parsed = JSON.parse(await readFile(indexPath, "utf8"));
      if (parsed.version === 1 && Array.isArray(parsed.docs)) {
        const currentFiles = await markdownFiles();
        if (currentFiles.length === parsed.docs.length) {
          const indexed = new Map(parsed.docs.map((doc) => [doc.path, doc]));
          let stale = false;
          for (const absolute of currentFiles) {
            const relative = path.relative(root, absolute).split(path.sep).join("/");
            const doc = indexed.get(relative);
            const info = await stat(absolute);
            if (!doc || doc.size !== info.size || doc.mtimeMs !== info.mtimeMs) { stale = true; break; }
          }
          if (!stale) return parsed.docs;
        }
      }
    } catch {}
    await rebuildIndex();
    return JSON.parse(await readFile(indexPath, "utf8")).docs;
  }

  async function search(query, limit = 5) {
    const terms = tokenize(query);
    if (!terms.size) return [];
    const docs = await readIndex();
    const matches = [];
    for (const doc of docs) {
      const bodyTerms = tokenize(`${doc.title} ${doc.headings.join(" ")} ${doc.content}`);
      let overlap = 0;
      for (const term of terms) if (bodyTerms.has(term)) overlap++;
      if (!overlap) continue;
      const exact = doc.content.toLowerCase().includes(query.toLowerCase()) ? 2 : 0;
      matches.push({ path: doc.path, title: doc.title, score: Math.round((overlap / terms.size + exact) * 100) / 100, excerpt: excerpt(doc.content, terms) });
    }
    return matches.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, Math.max(1, Math.min(limit, 20)));
  }

  async function capture(input) {
    const lesson = requiredText(input.lesson, "lesson");
    const targetPath = requiredText(input.targetPath, "targetPath");
    const sectionHeading = requiredText(input.sectionHeading, "sectionHeading");
    const appliesTo = requiredList(input.appliesTo, "appliesTo", 1);
    const evidence = requiredList(input.evidence, "evidence", 1);
    const verification = Array.isArray(input.verification) ? input.verification : [];
    const sessionId = requiredText(input.sessionId, "sessionId");
    const changedFiles = requiredList(input.changedFiles, "changedFiles", 1);
    const scopeDecision = evaluateKnowledgeScope({ ...input, lesson, sectionHeading, appliesTo });
    if (scopeDecision.status !== "eligible") throw new Error(`${scopeDecision.status === "insufficient-evidence" ? "Insufficient evidence" : "Rejected"}: ${scopeDecision.reason}`);
    if (lesson.length < 120 || (lesson.match(/[.!?](?:\s|$)/g) || []).length < 2) throw new Error("Rejected: a reusable lesson needs at least 120 characters and two complete, actionable statements.");
    if (appliesTo.some((item) => item.length < 12)) throw new Error("Rejected: each applicability statement must define a concrete context.");
    if (evidence.some((item) => item.length < 24)) throw new Error("Rejected: each evidence item must name an observable artifact or result.");
    const lessonTerms = tokenize(lesson);
    const supportTerms = tokenize([...evidence, ...verification.flatMap((item) => [item?.command || "", item?.result || ""])].join(" "));
    const supportedCount = [...lessonTerms].filter((term) => supportTerms.has(term)).length;
    if (supportedCount < 3 || supportedCount / Math.max(1, lessonTerms.size) < 0.12) throw new Error("Rejected: the evidence and verification do not substantively support the submitted lesson. Add specific, related observations.");
    if (!verification.some((item) => item && typeof item.command === "string" && item.command.trim() && typeof item.result === "string" && /\b(pass|passed|success|successful)\b/i.test(item.result))) {
      throw new Error("Rejected: provide at least one named verification command with an explicit passing result.");
    }
    if ([lesson, sectionHeading, ...appliesTo, ...evidence, sessionId, ...changedFiles, ...verification.flatMap((item) => [item.command || "", item.result || ""])].some((value) => SENSITIVE.test(value) || PERSONAL.test(value))) {
      throw new Error("Rejected: content appears to include a credential, secret, or personal email address. Remove it before retrying.");
    }
    if (/(?:todo|tbd|works on my machine|always use|best practice is)/i.test(lesson)) throw new Error("Rejected: lesson is too generic or unresolved to qualify as canonical knowledge.");
    const { normalized, absolute } = resolveInside(targetPath);
    if (!INCLUDED_ROOTS.some((folder) => normalized.startsWith(`${folder}/`)) || !normalized.endsWith(".md")) throw new Error("Rejected: targetPath must name canonical Markdown inside an approved knowledge category.");
    await rejectSymlinkPath(normalized);
    const info = await stat(absolute).catch(() => null);
    if (!info?.isFile()) throw new Error("Rejected: targetPath does not name an existing canonical Markdown document.");
    if (!/^[^\r\n#]{3,100}$/.test(sectionHeading)) throw new Error("Rejected: sectionHeading must be a plain heading of 3 to 100 characters.");

    const original = await readFile(absolute, "utf8");
    if (SENSITIVE.test(original)) throw new Error("Rejected: target contains a credential-like string; it needs a separate security review.");
    const lessonFingerprint = sha(lesson.toLowerCase().replace(/\W+/g, " ").trim());
    const comparison = await compareCanonicalLessons({ lesson, appliesTo, evidence });
    if (["duplicate", "conflict", "insufficient-evidence"].includes(comparison.status)) return comparison;

    const updateId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`;
    const historyDirectory = path.join(historyRoot, updateId);
    await mkdir(historyDirectory, { recursive: true });
    const beforePath = path.join(historyDirectory, "before.md");
    await copyFile(absolute, beforePath);
    const added = [
      "",
      `### ${sectionHeading}`,
      "",
      lesson.trim(),
      "",
      `- Applies to: ${appliesTo.join("; ")}`
    ].join("\n");
    let updated;
    const headingLine = `## ${sectionHeading}`;
    if (original.includes(headingLine)) {
      const index = original.indexOf(headingLine) + headingLine.length;
      updated = `${original.slice(0, index)}${added}${original.slice(index)}`;
    } else {
      updated = `${original.trimEnd()}\n\n${headingLine}${added}\n`;
    }
    const temporaryPath = `${absolute}.${updateId}.tmp`;
    await writeFile(temporaryPath, updated, { encoding: "utf8", flag: "wx" });
    if (sha(await readFile(absolute, "utf8")) !== sha(original)) {
      await rmTemporary(temporaryPath);
      throw new Error("Update refused: the canonical document changed during capture. Retry after review.");
    }
    await rename(temporaryPath, absolute);
    const record = {
      updateId, targetPath: normalized, createdAt: new Date().toISOString(), sessionId,
      provider: input.provider || "unspecified", eventId: input.eventId || null,
      classification: { category: input.classification.category, scope: input.classification.scope },
      beforeHash: sha(original), afterHash: sha(updated), lessonFingerprint,
      evidenceCount: evidence.length, verificationCount: verification.length,
      changedFiles: changedFiles.map((item) => item.slice(0, 300))
    };
    await writeFile(path.join(historyDirectory, "record.json"), `${JSON.stringify(record, null, 2)}\n`, "utf8");
    await writeFile(journalPath, `${JSON.stringify({ ...record, status: "applied" })}\n`, { encoding: "utf8", flag: "a" });
    await rebuildIndex();
    return { status: "applied", ...record, history: path.relative(root, beforePath).split(path.sep).join("/") };
  }

  async function compareCanonicalLessons(candidate) {
    const existingSections = [];
    for (const absolute of await markdownFiles()) {
      const content = await readFile(absolute, "utf8");
      const relative = path.relative(root, absolute).split(path.sep).join("/");
      existingSections.push(...extractKnowledgeUnits(content, relative));
    }
    return compareKnowledge(candidate, existingSections);
  }

  async function captureProviderEvent(input) {
    const id = input.eventId || randomUUID();
    const base = { eventId: id, provider: input.provider, observedAt: input.observedAt || new Date().toISOString() };
    const recordDecision = async (status, reason, details = {}) => {
      await mkdir(historyRoot, { recursive: true });
      await writeFile(journalPath, `${JSON.stringify({ ...base, ...details, status, reason, recordedAt: new Date().toISOString() })}\n`, { encoding: "utf8", flag: "a" });
      return { status, ...base, ...details, reason };
    };
    const scopeDecision = evaluateKnowledgeScope(input);
    if (scopeDecision.status !== "eligible") return recordDecision(scopeDecision.status, scopeDecision.reason);
    if (!input.lesson || input.lesson.length < 120 || !input.targetPath || !input.sectionHeading || !input.sessionId) {
      return recordDecision("insufficient-evidence", "The event is missing a substantive lesson or required destination and provenance fields.");
    }
    if (!Array.isArray(input.evidence) || input.evidence.length === 0 || !Array.isArray(input.changedFiles) || input.changedFiles.length === 0) {
      return recordDecision("insufficient-evidence", "No concrete evidence or changed-file provenance was supplied.");
    }
    if (!Array.isArray(input.verification) || !input.verification.some((item) => item?.command && /\b(pass|passed|success|successful)\b/i.test(item?.result || ""))) {
      return recordDecision("insufficient-evidence", "No named verification command with an observed passing result was supplied.");
    }
    try {
      const result = await capture(input);
      if (["duplicate", "conflict", "insufficient-evidence"].includes(result.status)) {
        const { targetPath, similarity } = result;
        return recordDecision(result.status, result.reason, { targetPath, similarity });
      }
      return { ...result, provider: input.provider, eventId: id };
    } catch (error) {
      return recordDecision("rejected", error.message);
    }
  }

  async function rollback(updateId) {
    if (!/^[0-9TZa-z-]+$/.test(updateId)) throw new Error("Invalid updateId.");
    const directory = path.join(historyRoot, updateId);
    const record = JSON.parse(await readFile(path.join(directory, "record.json"), "utf8"));
    const { absolute } = resolveInside(record.targetPath);
    const current = await readFile(absolute, "utf8");
    if (sha(current) !== record.afterHash) throw new Error("Rollback refused: the canonical document changed again after this update. Review the current file and history manually.");
    const original = await readFile(path.join(directory, "before.md"), "utf8");
    const temporaryPath = `${absolute}.${updateId}.rollback.tmp`;
    await writeFile(temporaryPath, original, { encoding: "utf8", flag: "wx" });
    await rename(temporaryPath, absolute);
    await writeFile(journalPath, `${JSON.stringify({ updateId, targetPath: record.targetPath, rolledBackAt: new Date().toISOString(), status: "rolled-back" })}\n`, { encoding: "utf8", flag: "a" });
    await rebuildIndex();
    return { status: "rolled-back", updateId, targetPath: record.targetPath };
  }

  async function watch({ intervalMs = 2000, onChange = () => {} } = {}) {
    let previous = new Map();
    const scan = async () => {
      const current = new Map();
      for (const absolute of await markdownFiles()) {
        const info = await stat(absolute);
        current.set(absolute, `${info.size}:${info.mtimeMs}`);
      }
      const changed = [...current].filter(([file, fingerprint]) => previous.get(file) !== fingerprint).map(([file]) => path.relative(root, file).split(path.sep).join("/"));
      const removed = [...previous.keys()].filter((file) => !current.has(file)).map((file) => path.relative(root, file).split(path.sep).join("/"));
      previous = current;
      if (changed.length || removed.length) {
        await rebuildIndex();
        onChange({ changed, removed, indexed: current.size, at: new Date().toISOString() });
      }
    };
    await scan();
    const timer = setInterval(() => scan().catch((error) => onChange({ error: error.message })), Math.max(500, intervalMs));
    return () => clearInterval(timer);
  }

  return { root, rebuildIndex, search, capture, captureProviderEvent, rollback, watch };
}

function requiredText(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Rejected: ${name} is required.`);
  return value.trim();
}
function requiredList(value, name, minimum) {
  if (!Array.isArray(value) || value.length < minimum || value.some((item) => typeof item !== "string" || !item.trim())) throw new Error(`Rejected: ${name} needs at least ${minimum} non-empty text item(s).`);
  return value.map((item) => item.trim());
}
async function rmTemporary(filePath) { const { unlink } = await import("node:fs/promises"); await unlink(filePath).catch(() => {}); }
function excerpt(content, terms) {
  const lines = content.split(/\r?\n/);
  const line = lines.findIndex((item) => [...terms].some((term) => item.toLowerCase().includes(term)));
  return (lines.slice(Math.max(0, line), Math.max(0, line) + 3).join(" ").trim() || content.slice(0, 240)).slice(0, 500);
}
