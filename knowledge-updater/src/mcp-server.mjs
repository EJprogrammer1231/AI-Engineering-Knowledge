import path from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { createUpdater } from "./updater.mjs";
import { captureCopilotEvent } from "./adapters/copilot.mjs";
import { captureCodexEvent } from "./adapters/codex.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const updater = createUpdater(root);
const stopWatching = await updater.watch({ onChange: (event) => { if (event.changed?.length || event.removed?.length) process.stderr.write(`AI-SKILLS Markdown index refreshed: ${event.changed?.length || 0} changed, ${event.removed?.length || 0} removed.\n`); } });
const classificationSchema = {
  type: "object",
  properties: {
    category: { type: "string", enum: ["reusable_engineering", "project_business_rule", "organization_policy", "customer_requirement", "temporary_implementation_decision", "unknown"] },
    scope: { type: "string", enum: ["cross_project", "project", "organization", "customer", "temporary", "unknown"] },
    rationale: { type: "string" }
  },
  required: ["category", "scope", "rationale"]
};
const tools = [
  { name: "search_knowledge", description: "Search approved AI-SKILLS Markdown for relevant guidance.", inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 20 } }, required: ["query"] } },
  { name: "capture_verified_knowledge", description: "Publish a reusable cross-project engineering principle after scope classification and evidence checks. Project, organization, customer, temporary, unknown, or mixed-scope lessons are not published.", inputSchema: { type: "object", properties: { lesson: { type: "string" }, targetPath: { type: "string" }, sectionHeading: { type: "string" }, appliesTo: { type: "array", items: { type: "string" } }, evidence: { type: "array", items: { type: "string" } }, verification: { type: "array", items: { type: "object", properties: { command: { type: "string" }, result: { type: "string" } }, required: ["command", "result"] } }, classification: classificationSchema, sessionId: { type: "string" }, changedFiles: { type: "array", items: { type: "string" } } }, required: ["lesson", "targetPath", "sectionHeading", "appliesTo", "evidence", "verification", "classification", "sessionId", "changedFiles"] } },
  {
    name: "capture_provider_event",
    description: "Submit a versioned Copilot or Codex development event to the shared evaluator. Returns applied, duplicate, conflict, insufficient-evidence, or rejected; only qualified evidence is published.",
    inputSchema: {
      type: "object",
      properties: {
        schemaVersion: { type: "integer", const: 1 },
        provider: { type: "string", enum: ["copilot", "codex"] },
        eventId: { type: "string" },
        observedAt: { type: "string" },
        sessionId: { type: "string" },
        activity: { type: "object", properties: { kind: { type: "string" }, summary: { type: "string" } } },
        changedFiles: { type: "array", items: { type: "string" } },
        candidate: {
          type: "object",
          properties: {
            lesson: { type: "string" }, targetPath: { type: "string" }, sectionHeading: { type: "string" },
            appliesTo: { type: "array", items: { type: "string" } },
            evidence: { type: "array", items: { type: "string" } },
            verification: { type: "array", items: { type: "object", properties: { command: { type: "string" }, result: { type: "string" } }, required: ["command", "result"] } },
            classification: classificationSchema
          },
          required: ["lesson", "targetPath", "sectionHeading", "classification"]
        }
      },
      required: ["schemaVersion", "provider", "candidate"]
    }
  },
  { name: "rollback_knowledge_update", description: "Restore a previous canonical Markdown version when it has not changed since the automatic update.", inputSchema: { type: "object", properties: { updateId: { type: "string" } }, required: ["updateId"] } }
];

function respond(id, result, error) {
  const body = error ? { jsonrpc: "2.0", id, error: { code: -32603, message: error.message || String(error) } } : { jsonrpc: "2.0", id, result };
  process.stdout.write(`${JSON.stringify(body)}\n`);
}

async function handle(message) {
  if (!message || message.jsonrpc !== "2.0") return;
  if (message.method === "notifications/initialized" || message.method?.startsWith("notifications/")) return;
  if (message.method === "initialize") return respond(message.id, { protocolVersion: message.params?.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "ai-skills-knowledge-updater", version: "1.0.0" } });
  if (message.method === "ping") return respond(message.id, {});
  if (message.method === "tools/list") return respond(message.id, { tools });
  if (message.method !== "tools/call") return respond(message.id, undefined, new Error(`Unsupported method ${message.method}`));
  try {
    const { name, arguments: input = {} } = message.params || {};
    let result;
    if (name === "search_knowledge") result = await updater.search(input.query, input.limit);
    else if (name === "capture_verified_knowledge") result = await updater.capture(input);
    else if (name === "capture_provider_event") result = input.provider === "copilot" ? await captureCopilotEvent(updater, input) : input.provider === "codex" ? await captureCodexEvent(updater, input) : (() => { throw new Error("Unsupported provider."); })();
    else if (name === "rollback_knowledge_update") result = await updater.rollback(input.updateId);
    else throw new Error(`Unknown tool ${name}`);
    respond(message.id, { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: { result } });
  } catch (error) {
    respond(message.id, { isError: true, content: [{ type: "text", text: error.message }] });
  }
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  try { await handle(JSON.parse(line)); }
  catch (error) { process.stderr.write(`Invalid MCP input: ${error.message}\n`); }
}
stopWatching();
