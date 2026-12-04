import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveTemplates } from "../src/resolve-templates.mjs";

const templateRoot = fileURLToPath(new URL("../templates/", import.meta.url));
const outputNames = ["README.md", "AGENTS.md", ".gitignore"];
const detection = (projectType) => ({
  projectType,
  confidence: projectType === "unknown" || projectType === "ambiguous" ? "low" : "high",
  confidenceReason: "Test evidence.",
  evidence: [],
  warnings: []
});

async function snapshotTemplates() {
  const output = [];
  async function walk(directory, relative = "") {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
    for (const entry of entries) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(fullPath, name);
      else if (entry.isFile()) output.push([name, (await readFile(fullPath)).toString("base64")]);
    }
  }
  await walk(templateRoot);
  return output;
}

test("resolves all five detected technologies and explicit unknown generic mode", async () => {
  const cases = [
    ["javascript", false, "JavaScript"],
    ["typescript", false, "TypeScript"],
    ["react-vite", false, "React + Vite"],
    ["node-express", false, "Node.js + Express"],
    ["mern", false, "MERN (React, Express, MongoDB)"],
    ["unknown", true, "Undetermined (generic documentation)"]
  ];
  for (const [projectType, genericMode, technologyName] of cases) {
    const resolved = await resolveTemplates({
      projectName: "example-project",
      detection: detection(projectType),
      genericMode
    });
    assert.deepEqual(Object.keys(resolved.files), outputNames);
    assert.equal(resolved.projectType, projectType === "unknown" ? "generic" : projectType);
    assert.ok(resolved.files["README.md"].includes(technologyName));
    assert.ok(resolved.files["AGENTS.md"].includes("Project-specific guidance"));
    assert.ok(resolved.files[".gitignore"].includes(".env.*.local"));
    assert.ok(resolved.files[".gitignore"].includes("!.env.example"));
    assert.ok(resolved.files[".gitignore"].includes(".DS_Store"));
    assert.ok(!/^\.env\.\*$/m.test(resolved.files[".gitignore"]));
  }
});

test("includes shared README sections and technology-specific content", async () => {
  const resolved = await resolveTemplates({ projectName: "web-app", detection: detection("react-vite") });
  const readme = resolved.files["README.md"];
  for (const heading of ["Overview", "Detected technology", "Setup instructions", "Project structure", "Development and testing", "React and Vite notes"]) {
    assert.ok(readme.includes(`## ${heading}`), heading);
  }
  assert.ok(readme.includes("web-app"));
  assert.ok(readme.includes("entry points and configuration"));
  assert.ok(!readme.includes("{{"));
});

test("includes instruction hierarchy, security, MCP availability caveat, and project guidance", async () => {
  const resolved = await resolveTemplates({ projectName: "api", detection: detection("node-express") });
  const agents = resolved.files["AGENTS.md"];
  assert.ok(agents.includes("Instruction hierarchy"));
  assert.ok(agents.includes("Security and secrets"));
  assert.ok(agents.includes("When the `aiSkillsKnowledge.search_knowledge` MCP tool is available"));
  assert.ok(agents.includes("Availability is not guaranteed"));
  assert.ok(agents.includes("Do not copy the AI-SKILLS knowledge base or its MCP configuration"));
  assert.ok(agents.includes("middleware, and route code"));
  assert.ok(!agents.includes("{{"));
});

test("rejects unknown detection unless generic mode is explicit", async () => {
  await assert.rejects(
    () => resolveTemplates({ projectName: "unknown", detection: detection("unknown") }),
    /explicit genericMode: true/
  );
  const resolved = await resolveTemplates({ projectName: "unknown", detection: detection("unknown"), genericMode: true });
  assert.equal(resolved.projectType, "generic");
  assert.equal(resolved.resolution, "explicit-generic-mode");
});

test("rejects ambiguous detection without explicit review and resolution", async () => {
  await assert.rejects(
    () => resolveTemplates({ projectName: "unclear", detection: detection("ambiguous") }),
    /explicit review and resolutionConfirmed/
  );
  await assert.rejects(
    () => resolveTemplates({ projectName: "unclear", detection: detection("ambiguous"), resolutionConfirmed: true }),
    /resolvedProjectType/
  );
  const resolved = await resolveTemplates({
    projectName: "unclear",
    detection: detection("ambiguous"),
    resolutionConfirmed: true,
    resolvedProjectType: "generic"
  });
  assert.equal(resolved.projectType, "generic");
  assert.equal(resolved.resolution, "explicit-ambiguous-resolution");
});

test("rejects unsupported types and invalid project names", async () => {
  await assert.rejects(
    () => resolveTemplates({ projectName: "bad", detection: detection("python") }),
    /Unsupported detected project type/
  );
  await assert.rejects(
    () => resolveTemplates({ projectName: "bad\nname", detection: detection("javascript") }),
    /single line/
  );
});

test("is deterministic and proposes exactly the three approved filenames", async () => {
  const input = { projectName: "repeatable", detection: detection("typescript") };
  const first = await resolveTemplates(input);
  const second = await resolveTemplates(input);
  assert.deepEqual(first, second);
  assert.deepEqual(Object.keys(first.files), outputNames);
});

test("does not invent package scripts, dependencies, routes, or setup commands", async () => {
  for (const projectType of ["javascript", "typescript", "react-vite", "node-express", "mern", "generic"]) {
    const resolved = await resolveTemplates({
      projectName: "sample",
      detection: detection(projectType === "generic" ? "unknown" : projectType),
      genericMode: projectType === "generic"
    });
    const allContent = Object.values(resolved.files).join("\n");
    assert.doesNotMatch(allContent, /npm (?:install|run)\b/i);
    assert.doesNotMatch(allContent, /\b(?:dependencies|scripts)\s*:/i);
    assert.doesNotMatch(allContent, /\/api\/|mongodb:\/\//i);
  }
});

test("resolution reads but does not modify repository-owned templates", async () => {
  const before = await snapshotTemplates();
  await resolveTemplates({ projectName: "read-only", detection: detection("javascript") });
  assert.deepEqual(await snapshotTemplates(), before);
});
