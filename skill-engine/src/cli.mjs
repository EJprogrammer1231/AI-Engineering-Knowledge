import path from "node:path";
import { fileURLToPath } from "node:url";
import { inventorySkills } from "./inventory.mjs";
import { createPackagingPreview } from "./preview.mjs";
import { generateCopilotPackage } from "./copilot-adapter.mjs";
import { runGovernanceCli } from "./governance-cli.mjs";
import {
  repositoryRoot,
  resolveSkillDirectory,
  validateSkillDirectory
} from "./skill-package.mjs";

function usage() {
  return [
    "Usage:",
    "  node skill-engine/src/cli.mjs inventory [--root <directory>]",
    "  node skill-engine/src/cli.mjs validate --skill <relative-directory> [--root <directory>]",
    "  node skill-engine/src/cli.mjs preview [--root <directory>]",
    "  node skill-engine/src/cli.mjs package-copilot --skill <id> --workspace <absolute-directory> [--root <directory>]",
    "  node skill-engine/src/cli.mjs skills review|approval|release ..."
  ].join("\n");
}

function parseOptions(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument !== "--root" && argument !== "--skill" && argument !== "--workspace") {
      throw new Error(`Unknown option: ${argument}`);
    }
    const value = args[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${argument}`);
    options[argument.slice(2)] = value;
    index += 1;
  }
  return options;
}

function writeJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

export async function runCli(args) {
  const [command, ...remaining] = args;
  if (command === "skills") {
    return runGovernanceCli(args, { defaultRoot: repositoryRoot });
  }
  if (!["inventory", "validate", "preview", "package-copilot"].includes(command)) {
    throw new Error(usage());
  }
  const options = parseOptions(remaining);
  const root = path.resolve(options.root || repositoryRoot);

  if (command === "package-copilot") {
    if (!options.skill || !options.workspace) {
      throw new Error("package-copilot requires --skill <id> and --workspace <absolute-directory>.");
    }
    writeJson(await generateCopilotPackage({
      skillId: options.skill,
      workspaceRoot: options.workspace,
      libraryRoot: path.join(root, "skill-library", "skills")
    }));
    return 0;
  }

  if (command === "inventory") {
    writeJson(await inventorySkills(root));
    return 0;
  }
  if (command === "validate") {
    if (!options.skill) throw new Error("validate requires --skill <relative-directory>.");
    const skillDirectory = await resolveSkillDirectory(root, options.skill);
    const result = await validateSkillDirectory(skillDirectory);
    writeJson({
      mode: "read-only",
      directory: path.relative(root, skillDirectory).replaceAll("\\", "/"),
      ...result
    });
    return result.valid ? 0 : 1;
  }
  writeJson(await createPackagingPreview(root));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv.slice(2)).then((status) => {
    process.exitCode = status;
  }).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  });
}
