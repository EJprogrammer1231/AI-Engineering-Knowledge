import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { repositoryRoot } from "./skill-package.mjs";
import { strictJsonParse } from "./trust-registry.mjs";

export function trustRegistryPath(root = repositoryRoot) {
  return path.join(path.resolve(root), "skill-engine", "governance", "trust", "v1", "registry.json");
}

export async function readTrustRegistry(root = repositoryRoot) {
  const filePath = trustRegistryPath(root);
  let info;
  try {
    info = await lstat(filePath);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  if (!info.isFile() || info.isSymbolicLink()) {
    throw new Error(`Trust registry must be a regular file: ${filePath}`);
  }
  try {
    return strictJsonParse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Corrupted trust registry at ${filePath}: ${error.message}`);
  }
}
