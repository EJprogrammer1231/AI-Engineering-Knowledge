import { lstat, readdir } from "node:fs/promises";
import path from "node:path";

const invalidWindowsCharacters = /[<>:"|?*\u0000-\u001f]/;
const reservedWindowsName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

export function normalizeRepositoryRelativePath(value) {
  if (typeof value !== "string" || !value || value !== value.trim() ||
      value.includes("\\") || value.includes("\0") ||
      path.posix.isAbsolute(value) || path.win32.isAbsolute(value) ||
      /^[A-Za-z]:/.test(value) || path.posix.normalize(value) !== value) {
    throw new Error("Repository paths must be normalized, POSIX-style relative paths.");
  }

  const parts = value.split("/");
  if (parts.some((part) =>
    !part || part === "." || part === ".." ||
    invalidWindowsCharacters.test(part) || part.endsWith(".") || part.endsWith(" ") ||
    reservedWindowsName.test(part)
  )) {
    throw new Error("Repository paths contain an invalid, empty, dot, traversal, or platform-reserved segment.");
  }
  return value;
}

export function resolveRepositoryPath(root, relativePath) {
  const normalizedPath = normalizeRepositoryRelativePath(relativePath);
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, ...normalizedPath.split("/"));
  const relative = path.relative(resolvedRoot, resolved);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)) {
    throw new Error("Repository path resolves outside the repository root.");
  }
  return resolved;
}

export async function inspectRepositoryPath(root, relativePath) {
  const resolvedRoot = path.resolve(root);
  const rootInfo = await lstat(resolvedRoot);
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
    throw new Error("Repository root must be a regular directory.");
  }

  const absolutePath = resolveRepositoryPath(resolvedRoot, relativePath);
  const relative = path.relative(resolvedRoot, absolutePath);
  const parts = relative.split(path.sep);
  let current = resolvedRoot;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) {
      throw new Error(`Repository path contains a symbolic link: ${relativePath}`);
    }
    if (index < parts.length - 1 && !info.isDirectory()) {
      throw new Error(`Repository path has a non-directory parent: ${relativePath}`);
    }
    if (index === parts.length - 1) return { absolutePath, info };
  }
  throw new Error(`Repository path does not resolve to a file or directory: ${relativePath}`);
}

export async function listRepositoryDirectoryEntries(root, relativeDirectory) {
  const { absolutePath, info } = await inspectRepositoryPath(root, relativeDirectory);
  if (!info.isDirectory()) {
    throw new Error(`Repository path is not a directory: ${relativeDirectory}`);
  }

  const entries = await readdir(absolutePath, { withFileTypes: true });
  const inspected = [];
  for (const entry of entries) {
    const relativePath = normalizeRepositoryRelativePath(`${relativeDirectory}/${entry.name}`);
    const entryInfo = await lstat(path.join(absolutePath, entry.name));
    const type = entryInfo.isSymbolicLink()
      ? "symlink"
      : entryInfo.isDirectory()
        ? "directory"
        : entryInfo.isFile()
          ? "file"
          : "special";
    inspected.push({ name: entry.name, relativePath, type });
  }
  return inspected;
}
