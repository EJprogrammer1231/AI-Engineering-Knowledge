import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { detectProjectType } from "../src/detect-project.mjs";
import { createTestFixture } from "./git-test-env.mjs";

async function fixture(t, { packageJson, files = {} } = {}) {
  const directory = await createTestFixture(t, "ai-skills-project-type-");

  if (packageJson !== undefined) {
    await writeFile(path.join(directory, "package.json"), packageJson, "utf8");
  }
  for (const [relativePath, content] of Object.entries(files)) {
    const target = path.join(directory, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
  }
  return directory;
}

async function createSymlinkOrSkip(t, target, linkPath, type) {
  try {
    await symlink(target, linkPath, type);
    return true;
  } catch (error) {
    if (["EACCES", "EINVAL", "ENOTSUP", "EOPNOTSUPP", "EPERM"].includes(error.code)) {
      t.skip(`Symlink creation is unavailable on this platform or for this user (${error.code}).`);
      return false;
    }
    throw error;
  }
}

const manifest = (value) => JSON.stringify(value);
const hasEvidence = (result, text) => result.evidence.some((item) => item.includes(text));
const hasWarning = (result, text) => result.warnings.some((item) => item.includes(text));

test("detects React with Vite production dependencies", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19", vite: "^6" } }),
    files: { "src/main.jsx": "" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "react-vite");
  assert.equal(result.confidence, "high");
  assert.match(result.confidenceReason, /Production React and Vite/);
  assert.ok(hasEvidence(result, "dependencies dependency: react"));
  assert.ok(hasEvidence(result, "dependencies dependency: vite"));
});

test("uses Vite devDependencies as tooling evidence with production React", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19" }, devDependencies: { vite: "^6" } })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "react-vite");
  assert.equal(result.confidence, "high");
  assert.match(result.confidenceReason, /Production React/);
  assert.ok(hasEvidence(result, "devDependencies dependency: vite"));
});

test("detects React with Vite configuration evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19" } }),
    files: { "vite.config.ts": "export default {};" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "react-vite");
  assert.ok(hasEvidence(result, "Vite configuration file: vite.config.ts"));
});

test("detects direct, wrapped, and chained Vite script commands as text", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19" },
      scripts: {
        dev: "cross-env NODE_ENV=development npx --yes vite --host",
        preview: "echo preview && npm exec -- vite preview"
      }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "react-vite");
  assert.ok(result.evidence.some((item) => item.includes('script "dev" matched Vite executable "vite"')));
  assert.ok(result.evidence.some((item) => item.includes('script "preview" matched Vite executable "vite"')));
});

test("does not treat print-only or unrelated Vite mentions as executable evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19" },
      scripts: { dev: "echo vite", test: "vitest run", info: "printf 'vite build'" }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.match(result.confidenceReason, /insufficient or conflicting/);
  assert.ok(hasWarning(result, "without credible Vite evidence"));
  assert.ok(!hasEvidence(result, "Vite executable"));
});

test("detects an Express backend from a recognized server entry file", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { express: "^5" } }),
    files: { "src/server.js": "" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "node-express");
  assert.equal(result.confidence, "high");
  assert.ok(hasEvidence(result, "dependencies dependency: express"));
  assert.ok(hasEvidence(result, "backend entry point: src/server.js"));
});

test("detects legitimate POSIX and Windows-style backend script paths", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { express: "^5" },
      scripts: {
        start: "node src/server.js",
        dev: "cross-env NODE_ENV=development node .\\backend\\app.mjs"
      }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "node-express");
  assert.ok(result.evidence.some((item) => item.includes('script "start" matched backend entry command')));
  assert.ok(result.evidence.some((item) => item.includes('script "dev" matched backend entry command')));
  assert.ok(result.evidence.some((item) => item.includes('script "dev" matched backend entry command') && item.includes("app.mjs")));
});

test("accepts direct and quoted backend entries", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { express: "^5" },
      scripts: {
        direct: "node src/server.js",
        dotPath: "node ./src/server.js",
        quoted: 'node "./src/server.js"',
        chained: "echo starting && node src/server.js"
      }
    }),
    files: { "src/server.js": "" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "node-express");
  for (const name of ["direct", "dotPath", "quoted", "chained"]) {
    assert.ok(result.evidence.some((item) => item.includes(`script ${JSON.stringify(name)} matched backend entry command`)), name);
  }
  assert.ok(result.evidence.some((item) => item.includes('script "quoted" matched backend entry command')));
  assert.ok(result.evidence.some((item) => item.includes('"node \\\"./src/server.js\\\""')));
});

test("rejects terminating Node options, unrelated arguments, and commands that only mention an entry", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { express: "^5" },
      scripts: {
        versionLong: "node --version src/server.js",
        versionShort: "node -v src/server.js",
        help: "node --help src/server.js",
        unrelatedArgument: "node build-tool src/server.js",
        printMention: "echo src/server.js",
        unrelatedTool: "tool --entry src/server.js"
      }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  for (const name of ["versionLong", "versionShort", "help", "unrelatedArgument", "printMention", "unrelatedTool"]) {
    assert.ok(!result.evidence.some((item) => item.includes(`script ${JSON.stringify(name)} matched backend entry command`)), name);
  }
});

test("does not treat print-only or arbitrary paths as Express backend evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { express: "^5" },
      scripts: { start: "echo src/server.js", info: "node_modules/.bin/tool src/server.js" }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "not sufficient to establish"));
  assert.ok(!hasEvidence(result, "backend entry command"));
});

test("does not execute package scripts while inspecting them", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19" },
      scripts: { dev: "node -e \"require('fs').writeFileSync('ran.txt', 'yes'); vite\"" }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  await assert.rejects(() => import("node:fs/promises").then(({ access }) => access(path.join(directory, "ran.txt"))), { code: "ENOENT" });
});

test("classifies MERN only with production React, Express, and MongoDB evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19", express: "^5", mongoose: "^8" }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "mern");
  assert.equal(result.confidence, "high");
  assert.match(result.confidenceReason, /production dependencies/);
  assert.ok(hasEvidence(result, "dependencies dependency: react"));
  assert.ok(hasEvidence(result, "dependencies dependency: express"));
  assert.ok(hasEvidence(result, "dependencies dependency: mongoose"));
});

test("returns ambiguous when MERN signals are split across dependency groups", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19" },
      devDependencies: { express: "^5" },
      optionalDependencies: { mongodb: "^6" }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "split across dependency sections"));
  assert.ok(hasEvidence(result, "dependencies dependency: react"));
  assert.ok(hasEvidence(result, "devDependencies dependency: express"));
  assert.ok(hasEvidence(result, "optionalDependencies dependency: mongodb"));
});

test("peer-only and optional-only Express do not establish a runtime backend", async (t) => {
  for (const group of ["peerDependencies", "optionalDependencies"]) {
    const directory = await fixture(t, {
      packageJson: manifest({ [group]: { express: "^5" } }),
      files: { "src/server.js": "" }
    });
    const result = await detectProjectType(directory);
    assert.equal(result.projectType, "ambiguous");
    assert.ok(hasEvidence(result, `${group} dependency: express`));
  }
});

test("package name and description do not count as framework evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      name: "react-vite-express-mongodb-project",
      description: "MERN app using React, Express, and MongoDB"
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.deepEqual(result.evidence, []);
});

test("ambiguous weak framework declarations do not override a React/Vite classification", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19" },
      devDependencies: { vite: "^6" },
      peerDependencies: { express: "^5" },
      optionalDependencies: { mongoose: "^8" }
    })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "split across dependency sections"));
});

test("React with Express but incomplete MERN evidence remains ambiguous", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19", express: "^5", vite: "^6" }
    }),
    files: { "src/server.js": "" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
});

test("React/Vite with a backend entry but no complete backend stack is ambiguous", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19", vite: "^6" } }),
    files: { "src/server.js": "" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "without a complete supported full-stack type"));
});

test("React plus MongoDB without Express remains ambiguous", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19", mongoose: "^8" }, devDependencies: { vite: "^6" } })
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
});

test("MERN takes priority over overlapping Vite and TypeScript evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({
      dependencies: { react: "^19", express: "^5", mongodb: "^6" },
      devDependencies: { vite: "^6", typescript: "^5" }
    }),
    files: { "tsconfig.json": "{}", "src/main.tsx": "", "src/server.ts": "" }
  });
  assert.equal((await detectProjectType(directory)).projectType, "mern");
});

test("React/Vite takes priority over TypeScript evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19" }, devDependencies: { vite: "^6", typescript: "^5" } }),
    files: { "tsconfig.json": "{}", "src/main.tsx": "" }
  });
  assert.equal((await detectProjectType(directory)).projectType, "react-vite");
});

test("Node/Express takes priority over TypeScript evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { express: "^5", typescript: "^5" } }),
    files: { "tsconfig.json": "{}", "src/server.ts": "" }
  });
  assert.equal((await detectProjectType(directory)).projectType, "node-express");
});

test("TypeScript takes priority over JavaScript in mixed-language projects", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ name: "mixed-language" }),
    files: { "src/app.js": "", "src/features/auth/client.ts": "" }
  });
  assert.equal((await detectProjectType(directory)).projectType, "typescript");
});

test("does not let TypeScript tooling alone override JavaScript source evidence", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ name: "js-with-ts-tooling", devDependencies: { typescript: "^5" } }),
    files: { "src/index.js": "" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "only JavaScript source was found"));
});

test("detects nested JavaScript and TypeScript source files", async (t) => {
  const jsDirectory = await fixture(t, {
    packageJson: manifest({ name: "nested-js" }),
    files: { "src/components/button/index.jsx": "" }
  });
  const tsDirectory = await fixture(t, {
    packageJson: manifest({ name: "nested-ts" }),
    files: { "src/features/auth/client.ts": "" }
  });
  const jsResult = await detectProjectType(jsDirectory);
  const tsResult = await detectProjectType(tsDirectory);
  assert.equal(jsResult.projectType, "javascript");
  assert.ok(hasEvidence(jsResult, "src/components/button/index.jsx"));
  assert.equal(tsResult.projectType, "typescript");
  assert.ok(hasEvidence(tsResult, "src/features/auth/client.ts"));
});

test("does not count source files under dependency or generated directories", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ name: "generated-only" }),
    files: {
      "src/node_modules/pkg/index.ts": "",
      "src/dist/generated.ts": "",
      "src/build/bundle.js": "",
      "src/.git/generated.ts": "",
      "src/generated/auto.ts": ""
    }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.ok(!result.evidence.some((item) => /node_modules|dist|build|\.git|generated/.test(item)));
});

test("bounds recursive source traversal", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ name: "deep-source" }),
    files: { "src/a/b/c/d/e/f/hidden.ts": "" }
  });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.ok(!hasEvidence(result, "hidden.ts"));
});

test("skips an over-limit directory without materializing or partially sampling its entries", async (t) => {
  const directory = await fixture(t);
  const sourceDirectory = path.join(directory, "src");
  await mkdir(sourceDirectory, { recursive: true });
  await Promise.all(Array.from({ length: 2_001 }, (_, index) =>
    writeFile(path.join(sourceDirectory, `source-${String(index).padStart(4, "0")}.ts`), "")));

  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "Source scan skipped src; it exceeds 2000 entries"));
  assert.ok(!result.evidence.some((item) => item.includes("source-")));
});

test("uses source-file evidence when package.json is missing", async (t) => {
  const directory = await fixture(t, { files: { "src/features/app.mjs": "" } });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "javascript");
  assert.ok(hasEvidence(result, "src/features/app.mjs"));
  assert.ok(hasWarning(result, "package.json is missing"));
});

test("returns unknown for an empty directory", async (t) => {
  const directory = await fixture(t);
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.equal(result.confidence, "low");
  assert.deepEqual(result.evidence, []);
});

test("returns unknown with a warning for malformed package.json", async (t) => {
  const directory = await fixture(t, { packageJson: "{ not valid json" });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "package.json is malformed JSON"));
});

test("returns ambiguous when Express lacks backend entry or configuration evidence", async (t) => {
  const directory = await fixture(t, { packageJson: manifest({ dependencies: { express: "^5" } }) });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "not sufficient"));
});

test("returns ambiguous when React lacks Vite evidence", async (t) => {
  const directory = await fixture(t, { packageJson: manifest({ dependencies: { react: "^19" } }) });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "without credible Vite evidence"));
});

test("returns unknown when package metadata has no decisive project evidence", async (t) => {
  const directory = await fixture(t, { packageJson: manifest({ name: "metadata-only" }) });
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "no decisive supported project-type evidence"));
});

test("rejects Windows UNC paths before filesystem access", async () => {
  const result = await detectProjectType(String.raw`\\server\share\project`);
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "Network/UNC project paths are not allowed"));
});

test("rejects forward-slash UNC paths before filesystem access", async () => {
  const result = await detectProjectType("//server/share/project");
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "Network/UNC project paths are not allowed"));
});

test("ordinary local paths continue to classify", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19", vite: "^6" } })
  });
  assert.equal((await detectProjectType(directory)).projectType, "react-vite");
});

test("does not follow a symlinked project root", async (t) => {
  const container = await fixture(t);
  const target = path.join(container, "target");
  const link = path.join(container, "project-link");
  await mkdir(target);
  await writeFile(path.join(target, "package.json"), manifest({ dependencies: { react: "^19", vite: "^6" } }));
  if (!await createSymlinkOrSkip(t, target, link, "dir")) return;
  const result = await detectProjectType(link);
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "Symlinked project roots are not followed"));
});

test("rejects a normal project child beneath a symlinked parent", async (t) => {
  const container = await fixture(t);
  const realParent = path.join(container, "real-parent");
  const project = path.join(realParent, "project");
  const aliasParent = path.join(container, "alias-parent");
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, "package.json"), manifest({ dependencies: { react: "^19", vite: "^6" } }));
  if (!await createSymlinkOrSkip(t, realParent, aliasParent, "dir")) return;

  const result = await detectProjectType(path.join(aliasParent, "project"));
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "Symlinked project path component was not followed"));
});

test("rejects multiple nested symlinked ancestors", async (t) => {
  const container = await fixture(t);
  const realRoot = path.join(container, "real-root");
  const realOne = path.join(realRoot, "one");
  const realTwo = path.join(realOne, "two");
  const project = path.join(realTwo, "project");
  const firstAlias = path.join(container, "alias-root");
  const secondAlias = path.join(realOne, "alias-two");
  await mkdir(project, { recursive: true });
  await writeFile(path.join(project, "package.json"), manifest({ dependencies: { react: "^19", vite: "^6" } }));
  if (!await createSymlinkOrSkip(t, realRoot, firstAlias, "dir")) return;
  if (!await createSymlinkOrSkip(t, realTwo, secondAlias, "dir")) return;

  const throughFirst = await detectProjectType(path.join(firstAlias, "one", "alias-two", "project"));
  const throughSecond = await detectProjectType(path.join(realOne, "alias-two", "project"));
  for (const result of [throughFirst, throughSecond]) {
    assert.equal(result.projectType, "unknown");
    assert.ok(hasWarning(result, "Symlinked project path component was not followed"));
  }
});

test("allows an ordinary nested local project path", async (t) => {
  const directory = await fixture(t, {
    packageJson: manifest({ dependencies: { react: "^19", vite: "^6" } })
  });
  const nestedProject = path.join(directory, "workspace", "apps", "web");
  await mkdir(nestedProject, { recursive: true });
  await writeFile(path.join(nestedProject, "package.json"), manifest({ dependencies: { react: "^19", vite: "^6" } }));
  assert.equal((await detectProjectType(nestedProject)).projectType, "react-vite");
});

test("returns a structured warning for a missing target beneath a valid local parent", async (t) => {
  const parent = await fixture(t);
  const result = await detectProjectType(path.join(parent, "missing", "project"));
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "Project directory does not exist"));
});

test("rejects parent traversal before resolving the supplied path", async (t) => {
  const parent = await fixture(t);
  const result = await detectProjectType(`${parent}${path.sep}..${path.sep}outside-project`);
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "parent traversal component"));
});

test("does not follow a symlinked package.json", async (t) => {
  const directory = await fixture(t);
  const target = path.join(directory, "outside-package.json");
  await writeFile(target, manifest({ dependencies: { react: "^19", vite: "^6" } }));
  if (!await createSymlinkOrSkip(t, target, path.join(directory, "package.json"), "file")) return;
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "unknown");
  assert.ok(hasWarning(result, "package.json"));
  assert.ok(hasWarning(result, "Symlink path was not followed"));
});

test("does not follow a symlinked marker file", async (t) => {
  const directory = await fixture(t, { packageJson: manifest({ dependencies: { react: "^19" } }) });
  const target = path.join(directory, "outside-vite.config.js");
  await writeFile(target, "");
  if (!await createSymlinkOrSkip(t, target, path.join(directory, "vite.config.js"), "file")) return;
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "Symlink path was not followed"));
});

test("does not follow a symlinked marker directory", async (t) => {
  const directory = await fixture(t, { packageJson: manifest({ dependencies: { express: "^5" } }) });
  const targetDirectory = path.join(directory, "outside-src");
  await mkdir(targetDirectory);
  await writeFile(path.join(targetDirectory, "server.js"), "");
  if (!await createSymlinkOrSkip(t, targetDirectory, path.join(directory, "src"), "dir")) return;
  const result = await detectProjectType(directory);
  assert.equal(result.projectType, "ambiguous");
  assert.ok(hasWarning(result, "Symlink path was not followed"));
});

test("rejects an empty path argument", async () => {
  await assert.rejects(() => detectProjectType(" "), TypeError);
});
