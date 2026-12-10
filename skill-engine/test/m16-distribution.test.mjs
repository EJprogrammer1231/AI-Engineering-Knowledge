import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { repositoryRoot } from "../src/skill-package.mjs";
import { DISTRIBUTION_MANIFEST_PATH } from "../src/release-evidence.mjs";

test("M16 M10 project-context files are explicitly excluded from public distribution", async () => {
  const manifestPath = path.join(repositoryRoot, ...DISTRIBUTION_MANIFEST_PATH.split("/"));
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const paths = [
    "05-project-context/projects/m10-windows-provider-prototype/README.md",
    "05-project-context/projects/m10-windows-provider-prototype/change-log.md",
    "05-project-context/projects/m10-windows-provider-prototype/implementation-plan.md",
    "05-project-context/projects/m10-windows-provider-prototype/requirements-register.md"
  ];
  for (const relativePath of paths) {
    const entry = manifest.files.find((candidate) => candidate.path === relativePath);
    assert.ok(entry, `${relativePath} must have an explicit manifest classification`);
    assert.equal(entry.classification, "EXCLUDE_PRIVATE_OR_RUNTIME");
  }
});
