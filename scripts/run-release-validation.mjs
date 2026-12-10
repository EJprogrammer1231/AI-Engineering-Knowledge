import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  assertCleanWorkingTree,
  assertValidationPassed,
  computeReleasePayloadFingerprint,
  createValidationEvidenceArtifact,
  executeValidationRun,
  parseTestSummary,
  verifyPostCommitEvidenceArtifact,
  writeValidationEvidenceArtifact
} from "../skill-engine/src/release-evidence.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export { parseTestSummary };

function usage() {
  process.stdout.write(
    "Usage:\n" +
    "  node scripts/run-release-validation.mjs --phase pre-commit --output <absolute-path>\n" +
    "  node scripts/run-release-validation.mjs --phase post-commit --output <absolute-path>\n" +
    "  node scripts/run-release-validation.mjs --verify <absolute-artifact-path>\n\n" +
    "Evidence is written outside the repository. Post-commit validation requires a clean working tree.\n"
  );
}

async function releasePayloadFingerprint() {
  const release = JSON.parse(await readFile(path.join(root, "RELEASE-INTEGRITY-MANIFEST.json"), "utf8"));
  return computeReleasePayloadFingerprint(release.files);
}

async function run() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") {
    usage();
    return;
  }
  if (args.length === 2 && args[0] === "--verify") {
    const { verificationRun } = await verifyPostCommitEvidenceArtifact(root, args[1]);
    process.stdout.write(
      `Post-commit evidence verified against ${verificationRun.source_state_before.source_revision}; ` +
      `${verificationRun.results.length} fixed validation commands passed in a fresh run.\n`
    );
    return;
  }
  if (args.length !== 4 || args[0] !== "--phase" || args[2] !== "--output" ||
      !["pre-commit", "post-commit"].includes(args[1])) {
    throw new Error("Specify --phase pre-commit|post-commit and --output <absolute-path>, or --verify <artifact-path>.");
  }

  const phase = args[1];
  const outputPath = args[3];
  if (phase === "post-commit") await assertCleanWorkingTree(root);
  const payloadFingerprint = await releasePayloadFingerprint();
  const run = await executeValidationRun(root);
  const artifact = createValidationEvidenceArtifact(run, { phase, payloadFingerprint });
  const savedPath = await writeValidationEvidenceArtifact(root, outputPath, artifact);
  process.stdout.write(`Wrote ${phase} validation evidence outside the repository: ${savedPath}\n`);
  assertValidationPassed(run);
  process.stdout.write(
    `${phase} candidate validation passed for ${run.source_state_before.source_revision}; ` +
    `${run.results.length} fixed validation commands executed.\n`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    await run();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
