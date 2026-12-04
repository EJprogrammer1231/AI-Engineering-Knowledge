const STOP_WORDS = new Set("the and for with from that this into when then than use using used are was were will should could would have has had not but can its their they them your after before only each file files code work test tests verified result evidence lesson update existing knowledge markdown skill a an to of on in by be as or it is this these those".split(" "));

const ACTION_GROUPS = [
  { id: "retention", positive: ["preserve", "retain", "keep", "maintain"], negative: ["discard", "remove", "delete", "drop", "erase", "replace"] },
  { id: "permission", positive: ["allow", "permit", "enable", "accept"], negative: ["deny", "forbid", "prohibit", "disable", "reject", "block"] },
  { id: "continuation", positive: ["stop", "halt", "terminate", "end"], negative: ["continue", "proceed"] },
  { id: "direction", positive: ["increase", "raise", "grow", "expand"], negative: ["decrease", "reduce", "lower", "shrink"] },
  { id: "membership", positive: ["include", "contain"], negative: ["exclude", "omit", "skip"] },
  { id: "response", positive: ["return", "emit", "send", "provide"], negative: ["withhold", "suppress"] },
  { id: "ordering", positive: ["before", "prior", "earlier"], negative: ["after", "later", "subsequent"] }
];
const ACTIONS = new Map(ACTION_GROUPS.flatMap((group) => [
  ...group.positive.map((word) => [word, { group: group.id, polarity: 1 }]),
  ...group.negative.map((word) => [word, { group: group.id, polarity: -1 }])
]));
const SYNONYMS = new Map([
  ["retain", "preserve"], ["kept", "preserve"], ["maintain", "preserve"],
  ["discard", "remove"], ["delete", "remove"], ["drop", "remove"], ["erase", "remove"], ["replace", "remove"],
  ["permit", "allow"], ["enable", "allow"], ["accept", "allow"],
  ["deny", "prohibit"], ["forbid", "prohibit"], ["disable", "prohibit"], ["reject", "prohibit"], ["block", "prohibit"],
  ["halt", "stop"], ["terminate", "stop"], ["end", "stop"], ["proceed", "continue"],
  ["raise", "increase"], ["grow", "increase"], ["expand", "increase"], ["reduce", "decrease"], ["lower", "decrease"], ["shrink", "decrease"],
  ["contain", "include"], ["omit", "exclude"], ["skip", "exclude"], ["emit", "return"], ["send", "return"], ["provide", "return"], ["suppress", "withhold"],
  ["prior", "before"], ["earlier", "before"], ["later", "after"], ["subsequent", "after"]
]);
const NEGATION = /\b(?:not|never|no|cannot|can't|mustn't|shouldn't|don't|doesn't|without)\b/i;
const SUPERSESSION = /\b(?:supersed\w*|outdated|obsolete|deprecat\w*|replace\s+(?:the\s+)?(?:earlier|previous|existing))\b/i;
const UNCERTAINTY = /\b(?:depending|sometimes|maybe|perhaps|uncertain|unclear|in some cases|as appropriate)\b/i;
const UNRESOLVED_RELATION = /\b(?:instead(?:\s+of)?|rather\s+than|as\s+opposed\s+to|contrary\s+to|alternatively|exception|except|unless|avoid)\b/i;
const CONDITION = /\b(?:if|when|unless|except|during|under|while|after|before|only|in)\b/i;
const ENVIRONMENTS = [
  { group: "environment", value: "production", pattern: /\b(?:production|prod(?:uction)? environment|live deployment)\b/i },
  { group: "environment", value: "development", pattern: /\b(?:development|dev environment|local development|debug build|debugging)\b/i },
  { group: "environment", value: "staging", pattern: /\b(?:staging|pre-production)\b/i },
  { group: "environment", value: "testing", pattern: /\b(?:test environment|testing environment|automated tests)\b/i },
  { group: "execution", value: "build", pattern: /\b(?:build time|compile time|during compilation)\b/i },
  { group: "execution", value: "runtime", pattern: /\b(?:runtime|while executing|during execution)\b/i },
  { group: "location", value: "client", pattern: /\b(?:client-side|browser-side|in the browser)\b/i },
  { group: "location", value: "server", pattern: /\b(?:server-side|backend|on the server)\b/i },
  { group: "connectivity", value: "online", pattern: /\b(?:online|connected network)\b/i },
  { group: "connectivity", value: "offline", pattern: /\b(?:offline|disconnected network)\b/i }
];

function words(text) {
  return (String(text || "").toLowerCase().match(/[a-z0-9][a-z0-9_-]{2,}/g) || []).filter((word) => !STOP_WORDS.has(word));
}

function normalizedTerms(text) {
  return new Set(words(text).map((word) => SYNONYMS.get(word) || word));
}

function topicTerms(text) {
  return new Set(words(text).filter((word) => !ACTIONS.has(word)).map((word) => SYNONYMS.get(word) || word));
}

function overlap(left, right) {
  let shared = 0;
  for (const term of left) if (right.has(term)) shared++;
  return {
    shared,
    coverage: shared / Math.max(1, Math.min(left.size, right.size)),
    similarity: shared / Math.max(1, new Set([...left, ...right]).size)
  };
}

function actionPolarities(text) {
  const tokens = String(text || "").toLowerCase().match(/[a-z][a-z'-]*/g) || [];
  const found = new Map();
  tokens.forEach((word, index) => {
    const action = ACTIONS.get(word);
    if (!action) return;
    const nearby = tokens.slice(Math.max(0, index - 2), index).join(" ");
    const polarity = NEGATION.test(nearby) ? -action.polarity : action.polarity;
    if (!found.has(action.group)) found.set(action.group, new Set());
    found.get(action.group).add(polarity);
  });
  return found;
}

function hasOpposedAction(left, right) {
  const a = actionPolarities(left);
  const b = actionPolarities(right);
  for (const [group, polarities] of a) {
    const other = b.get(group);
    if (!other) continue;
    if ([...polarities].some((polarity) => [...other].some((value) => value !== polarity))) return true;
  }
  return false;
}

function contextLabels(text) {
  return ENVIRONMENTS.filter(({ pattern }) => pattern.test(text)).map(({ group, value }) => `${group}:${value}`);
}

function contextGroups(labels) {
  const groups = new Map();
  for (const label of labels) {
    const [group, value] = label.split(":");
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group).add(value);
  }
  return groups;
}

function conditionTerms(text) {
  const terms = new Set();
  const pattern = /\b(?:if|when|unless|except|during|under|while|after|before|only)\b([^.;,\n]+)/gi;
  for (const match of text.matchAll(pattern)) {
    const condition = match[1].split(/\b(?:and|but)\b/i, 1)[0];
    for (const term of topicTerms(condition)) terms.add(term);
  }
  return terms;
}

function contextRelation(candidateText, existingText) {
  const candidateGroups = contextGroups(contextLabels(candidateText));
  const existingGroups = contextGroups(contextLabels(existingText));
  let matchedContext = false;
  for (const [group, candidateValues] of candidateGroups) {
    const existingValues = existingGroups.get(group);
    if (!existingValues) continue;
    const shared = [...candidateValues].filter((value) => existingValues.has(value));
    if (!shared.length) return "disjoint";
    if (candidateValues.size > 1 || existingValues.size > 1) return "uncertain";
    matchedContext = true;
  }
  if (matchedContext) return "overlap";
  if (candidateGroups.size && existingGroups.size) return "uncertain";

  const candidateConditional = CONDITION.test(candidateText);
  const existingConditional = CONDITION.test(existingText);
  if (!candidateConditional || !existingConditional) return "overlap";
  const candidateConditions = conditionTerms(candidateText);
  const existingConditions = conditionTerms(existingText);
  const shared = overlap(candidateConditions, existingConditions);
  if (shared.shared >= 1 && shared.coverage >= 0.45) return "overlap";
  return "uncertain";
}

function evidenceReferences(evidence, section) {
  const searchable = evidence.join(" ").toLowerCase().replaceAll("\\", "/");
  const file = section.path.toLowerCase().replaceAll("\\", "/");
  return searchable.includes(file) || (section.heading && searchable.includes(section.heading.toLowerCase()));
}

function result(status, section, metrics, reason) {
  return { status, targetPath: section.path, reason, similarity: Number(metrics.similarity.toFixed(2)) };
}

export function extractKnowledgeUnits(content, relativePath) {
  const sections = [];
  let heading = pathTitle(relativePath);
  let lines = [];
  const flush = () => {
    if (!lines.length) return;
    const appliesTo = lines.filter((line) => /^\s*[-*]\s*applies\s+to\s*:/i.test(line)).map((line) => line.replace(/^\s*[-*]\s*applies\s+to\s*:\s*/i, "").trim());
    const body = lines.filter((line) => !/^\s*[-*]\s*applies\s+to\s*:/i.test(line)).join("\n").replace(/```[\s\S]*?```/g, " ");
    const paragraphs = body.split(/\n\s*\n/).flatMap((paragraph) => {
      const cleanLines = paragraph.split(/\r?\n/).map((line) => line.replace(/^\s*[-*+]\s+/, "").trim()).filter(Boolean);
      return cleanLines.length > 1 && cleanLines.every((line) => /^\S/.test(line)) && paragraph.split(/\r?\n/).every((line) => /^\s*[-*+]\s+/.test(line))
        ? cleanLines
        : [cleanLines.join(" ")];
    }).map((text) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[`*_>#]/g, "").trim()).filter((text) => words(text).length);
    for (const text of paragraphs) sections.push({ path: relativePath, heading, text, appliesTo });
    lines = [];
  };

  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^#{2,4}\s+(.+)$/);
    if (match) {
      flush();
      heading = match[1].trim();
    } else if (/^#\s+/.test(line)) {
      flush();
      heading = line.replace(/^#\s+/, "").trim();
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}

function pathTitle(relativePath) {
  return String(relativePath || "").split(/[\\/]/).pop()?.replace(/\.md$/i, "") || "document";
}

export function compareKnowledge(candidate, existingSections) {
  const candidateText = [candidate.lesson, ...(candidate.appliesTo || [])].join("\n");
  const candidateTerms = normalizedTerms(candidate.lesson);
  const candidateTopics = topicTerms(candidate.lesson);
  const supersessionClaim = SUPERSESSION.test(candidate.lesson);
  let duplicate = null;
  let unresolved = null;
  let supersessionReferenceFound = false;

  for (const section of existingSections) {
    const existingText = [section.text, ...(section.appliesTo || [])].join("\n");
    const existingTerms = normalizedTerms(section.text);
    const existingTopics = topicTerms(section.text);
    const metrics = overlap(candidateTopics, existingTopics);
    const related = metrics.shared >= 2 && metrics.coverage >= 0.45;

    if (supersessionClaim) {
      if (evidenceReferences(candidate.evidence || [], section)) {
        supersessionReferenceFound = true;
        return result("conflict", section, metrics, "Explicit supersession claims are held for human review; the updater never replaces existing knowledge automatically.");
      }
      if (related) {
        unresolved ||= result("insufficient-evidence", section, metrics, "A supersession claim must cite the existing knowledge section and still needs human review.");
      }
    }

    if (!related) continue;

    const contexts = contextRelation(candidateText, existingText);
    if (hasOpposedAction(candidate.lesson, section.text)) {
      if (contexts === "disjoint") continue;
      if (contexts === "uncertain" || UNCERTAINTY.test(candidate.lesson)) {
        unresolved ||= result("insufficient-evidence", section, metrics, "Related guidance has opposing actions, but applicability conditions are unclear; clarify the conditions before publishing.");
        continue;
      }
      return result("conflict", section, metrics, "Related guidance contains an opposing actionable condition; human review is required.");
    }

    if ((UNCERTAINTY.test(candidate.lesson) || UNRESOLVED_RELATION.test(candidate.lesson)) && metrics.coverage >= 0.55) {
      unresolved ||= result("insufficient-evidence", section, metrics, "Related guidance uses uncertain or contrastive wording without a supported relationship; clarify the claim before publishing.");
      continue;
    }

    const exact = [...candidateTerms].sort().join(" ") === [...existingTerms].sort().join(" ");
    const allMetrics = overlap(candidateTerms, existingTerms);
    if (exact || (allMetrics.coverage >= 0.8 && allMetrics.similarity >= 0.55)) {
      duplicate ||= result("duplicate", section, allMetrics, "A semantically similar lesson already exists in canonical knowledge.");
    }
  }

  if (supersessionClaim && !supersessionReferenceFound) {
    return unresolved || { status: "insufficient-evidence", reason: "A supersession claim must reference the existing knowledge section and still needs human review." };
  }
  if (unresolved) return unresolved;
  return duplicate || { status: "clear" };
}
