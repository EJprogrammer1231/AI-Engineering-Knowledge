import { readFile } from "node:fs/promises";

const PROFILES = Object.freeze({
  javascript: {
    name: "JavaScript",
    sectionTitle: "JavaScript notes",
    section: "Use the JavaScript files and module conventions observed in this project. Do not assume a framework, runtime command, or package manager.",
    guidance: "Preserve the project's existing JavaScript module and runtime conventions. Verify available scripts before using them."
  },
  typescript: {
    name: "TypeScript",
    sectionTitle: "TypeScript notes",
    section: "Use the TypeScript configuration and source files observed in this project. Do not assume a build command or compiler options.",
    guidance: "Respect the existing TypeScript configuration and types. Verify compiler and test commands before using them."
  },
  "react-vite": {
    name: "React + Vite",
    sectionTitle: "React and Vite notes",
    section: "Document the existing React and Vite setup only after inspecting its entry points and configuration. No routes, component structure, or scripts are assumed.",
    guidance: "Follow the existing React component and Vite configuration patterns. Do not infer routes, state management, or scripts from detection alone."
  },
  "node-express": {
    name: "Node.js + Express",
    sectionTitle: "Backend notes",
    section: "Document the existing server entry point and configuration only after inspecting them. No API routes, middleware, or scripts are assumed.",
    guidance: "Inspect existing server, middleware, and route code before changing it. Do not invent endpoints or assume a startup command."
  },
  mern: {
    name: "MERN (React, Express, MongoDB)",
    sectionTitle: "Full-stack notes",
    section: "Describe frontend, backend, and database responsibilities only from verified project files. No routes, schemas, connection settings, or scripts are assumed.",
    guidance: "Inspect the existing frontend, backend, and database code independently. Do not invent routes, data models, connection settings, or cross-layer architecture."
  },
  generic: {
    name: "Undetermined (generic documentation)",
    sectionTitle: "Project notes",
    section: "Record only project details confirmed from existing files. The technology stack was not established.",
    guidance: "Use these generic instructions until the project's language, framework, and toolchain are established from its files. Do not guess."
  }
});

const SUPPORTED_DETECTED_TYPES = new Set([
  "javascript", "typescript", "react-vite", "node-express", "mern"
]);
const TEMPLATE_NAME_BY_TYPE = Object.freeze({
  javascript: "javascript",
  typescript: "typescript",
  "react-vite": "react-vite",
  "node-express": "node-express",
  mern: "mern",
  generic: "generic"
});

function requireProjectName(projectName) {
  if (typeof projectName !== "string" || projectName.trim() === "") {
    throw new TypeError("projectName must be a non-empty string.");
  }
  if (/[\r\n\0]/.test(projectName)) {
    throw new TypeError("projectName must be a single line without NUL characters.");
  }
  return projectName;
}

function escapeMarkdownText(value) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("`", "\\`")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function selectProfile({ detection, genericMode, resolutionConfirmed, resolvedProjectType }) {
  const detectedType = detection?.projectType;
  if (detectedType === "unknown") {
    if (genericMode !== true) {
      throw new Error("Unknown project type requires an explicit genericMode: true decision.");
    }
    if (resolutionConfirmed === true || resolvedProjectType !== null) {
      throw new Error("Unknown detection uses genericMode only; resolution options are reserved for ambiguous detection.");
    }
    return { projectType: "generic", resolution: "explicit-generic-mode" };
  }

  if (detectedType === "ambiguous") {
    if (genericMode === true) {
      throw new Error("Ambiguous detection requires an explicit resolvedProjectType, not genericMode.");
    }
    if (resolutionConfirmed !== true) {
      throw new Error("Ambiguous detection requires explicit review and resolutionConfirmed: true.");
    }
    if (!SUPPORTED_DETECTED_TYPES.has(resolvedProjectType) && resolvedProjectType !== "generic") {
      throw new Error("Ambiguous detection requires a supported resolvedProjectType or explicit generic resolution.");
    }
    return { projectType: resolvedProjectType, resolution: "explicit-ambiguous-resolution" };
  }

  if (!SUPPORTED_DETECTED_TYPES.has(detectedType)) {
    throw new Error(`Unsupported detected project type: ${String(detectedType)}.`);
  }
  if (genericMode === true || resolutionConfirmed === true || resolvedProjectType !== undefined && resolvedProjectType !== null) {
    throw new Error("Explicit resolution options may only be used for unknown or ambiguous detection.");
  }
  return { projectType: detectedType, resolution: "detector" };
}

function interpolate(template, values) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => Object.hasOwn(values, key) ? values[key] : match);
}

async function readCommonTemplate(name) {
  return readFile(new URL(`../templates/common/${name}`, import.meta.url), "utf8");
}

async function readGitignore(name) {
  return readFile(new URL(`../templates/gitignore/${name}`, import.meta.url), "utf8");
}

/**
 * Resolves the fixed, repository-owned template set. It reads only files under
 * this module's templates directory and never accesses the target project.
 */
export async function resolveTemplates({
  projectName,
  detection,
  genericMode = false,
  resolutionConfirmed = false,
  resolvedProjectType = null
} = {}) {
  requireProjectName(projectName);
  if (!detection || typeof detection !== "object" || Array.isArray(detection)) {
    throw new TypeError("detection must be the structured result returned by the Step 1 detector.");
  }

  const selected = selectProfile({ detection, genericMode, resolutionConfirmed, resolvedProjectType });
  const profile = PROFILES[selected.projectType];
  const templateName = TEMPLATE_NAME_BY_TYPE[selected.projectType];
  const [readmeTemplate, agentsTemplate, gitignore] = await Promise.all([
    readCommonTemplate("README.md"),
    readCommonTemplate("AGENTS.md"),
    readGitignore(templateName)
  ]);
  const values = {
    PROJECT_NAME: escapeMarkdownText(projectName),
    TECHNOLOGY_NAME: profile.name,
    TECHNOLOGY_SECTION_TITLE: profile.sectionTitle,
    TECHNOLOGY_SECTION: profile.section,
    TECHNOLOGY_GUIDANCE: profile.guidance
  };

  return {
    projectName,
    projectType: selected.projectType,
    resolution: selected.resolution,
    files: {
      "README.md": interpolate(readmeTemplate, values),
      "AGENTS.md": interpolate(agentsTemplate, values),
      ".gitignore": gitignore
    }
  };
}
