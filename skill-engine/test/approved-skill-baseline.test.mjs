import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  assertApprovedSkillBaseline,
  readApprovedSkillBaseline
} from "../src/approved-skill-baseline.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

async function makeBaselineFixture(t) {
  const baseline = await readApprovedSkillBaseline();
  const root = await mkdtemp(path.join(os.tmpdir(), "approved-skill-baseline-"));
  t.after(async () => rm(root, { recursive: true, force: true }));

  for (const relativePath of baseline.baseline_agent_skills) {
    const source = path.join(repositoryRoot, ...relativePath.split("/"));
    const destination = path.join(root, ...relativePath.split("/"));
    await mkdir(path.dirname(destination), { recursive: true });
    await cp(source, destination);
  }
  for (const skill of baseline.approved_skills) {
    for (const directory of [skill.canonical_directory, skill.copilot_directory]) {
      await cp(
        path.join(repositoryRoot, ...directory.split("/")),
        path.join(root, ...directory.split("/")),
        { recursive: true }
      );
    }
  }

  const approvedNames = [
    ...baseline.approved_skills.map(({ name }) => name),
    "interactive-3d-web-engineering"
  ];
  return {
    baseline,
    root,
    manifest: {
      agent_skills: baseline.baseline_agent_skills,
      approved_agent_skills: approvedNames.map((name) =>
        `.agents/skills/${name}/SKILL.md`),
      copilot_skill_mirrors: approvedNames.map((name) =>
        `.github/skills/${name}/SKILL.md`)
    }
  };
}

test("existing approved skill packages and mirrors match the immutable baseline", async (t) => {
  const { root, manifest } = await makeBaselineFixture(t);
  await assert.doesNotReject(assertApprovedSkillBaseline(root, manifest));
});

test("existing approved skill content drift is rejected", async (t) => {
  const { root, manifest, baseline } = await makeBaselineFixture(t);
  const file = path.join(
    root,
    ...baseline.approved_skills[0].canonical_directory.split("/"),
    "SKILL.md"
  );
  await writeFile(file, "changed package\n");
  await assert.rejects(assertApprovedSkillBaseline(root, manifest), /changed from its baseline/i);
});

test("new files in an existing approved skill package are rejected", async (t) => {
  const { root, manifest, baseline } = await makeBaselineFixture(t);
  const file = path.join(
    root,
    ...baseline.approved_skills[0].canonical_directory.split("/"),
    "unreviewed.md"
  );
  await writeFile(file, "unreviewed\n");
  await assert.rejects(assertApprovedSkillBaseline(root, manifest), /file set changed/i);
});

test("registration changes cannot expand the approved baseline", async (t) => {
  const { root, manifest } = await makeBaselineFixture(t);
  manifest.approved_agent_skills.push(".agents/skills/unapproved-skill/SKILL.md");
  manifest.copilot_skill_mirrors.push(".github/skills/unapproved-skill/SKILL.md");
  await assert.rejects(assertApprovedSkillBaseline(root, manifest), /Only the existing approved skills/i);
});
