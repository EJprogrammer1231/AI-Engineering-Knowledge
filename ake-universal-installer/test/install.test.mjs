import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { applyInstallPlan, createInstallPlan, inspectInstallPlan } from '../src/install.mjs';

async function makeProjectDirectory() {
  return mkdtemp(path.join(os.tmpdir(), 'ake-install-test-'));
}

test('install plan includes only selected agent instruction files', () => {
  const targetPath = path.resolve('test-project');
  const plan = createInstallPlan({
    projectName: 'Example Project',
    targetPath,
    agents: ['codex', 'claude']
  });

  assert.deepEqual(plan.files.map((file) => file.relativePath), ['AGENTS.md', 'CLAUDE.md']);
  assert.ok(plan.files.every((file) => file.contents.includes('Example Project')));
});

test('install plan rejects invalid project names, paths, and agent selections', () => {
  const targetPath = path.resolve('test-project');
  for (const input of [
    { projectName: '', targetPath, agents: ['codex'] },
    { projectName: ' two\nlines ', targetPath, agents: ['codex'] },
    { projectName: 'Demo', targetPath: 'relative/project', agents: ['codex'] },
    { projectName: 'Demo', targetPath, agents: [] },
    { projectName: 'Demo', targetPath, agents: ['unknown'] },
    { projectName: 'Demo', targetPath, agents: ['codex', 'codex'] }
  ]) {
    assert.throws(() => createInstallPlan(input), { name: 'InputError' });
  }

  if (process.platform === 'win32') {
    assert.throws(() => createInstallPlan({
      projectName: 'Demo',
      targetPath: '\\\\server\\share\\project',
      agents: ['codex']
    }), /UNC and Windows device paths are not supported/);
  }
});

test('inspection previews creation without writing project files', async (t) => {
  const targetPath = await makeProjectDirectory();
  t.after(() => rm(targetPath, { recursive: true, force: true }));
  const plan = createInstallPlan({ projectName: 'Preview App', targetPath, agents: ['copilot'] });

  const inspection = await inspectInstallPlan(plan);

  assert.deepEqual(inspection.filesToCreate, ['.github/copilot-instructions.md']);
  assert.deepEqual(await readdir(targetPath), []);
});

test('installation requires confirmation and creates only selected project-local files', async (t) => {
  const targetPath = await makeProjectDirectory();
  t.after(() => rm(targetPath, { recursive: true, force: true }));
  const plan = createInstallPlan({
    projectName: 'Demo Service',
    targetPath,
    agents: ['codex', 'copilot']
  });

  await assert.rejects(applyInstallPlan(plan), /Explicit confirmation is required/);
  assert.deepEqual(await readdir(targetPath), []);

  const result = await applyInstallPlan(plan, { confirm: true });

  assert.equal(result.status, 'INSTALLED');
  assert.deepEqual(result.createdFiles, ['AGENTS.md', '.github/copilot-instructions.md']);
  assert.match(await readFile(path.join(targetPath, 'AGENTS.md'), 'utf8'), /Demo Service/);
  assert.match(await readFile(path.join(targetPath, '.github', 'copilot-instructions.md'), 'utf8'), /Demo Service/);
  assert.equal(await readdir(path.join(targetPath, '.github')).then((files) => files.length), 1);
});

test('existing selected-agent files are preserved and block the complete installation', async (t) => {
  const targetPath = await makeProjectDirectory();
  t.after(() => rm(targetPath, { recursive: true, force: true }));
  await mkdir(path.join(targetPath, '.github'));
  await writeFile(path.join(targetPath, '.github', 'copilot-instructions.md'), 'owner content\n');
  const plan = createInstallPlan({
    projectName: 'Conflict App',
    targetPath,
    agents: ['codex', 'copilot']
  });

  await assert.rejects(inspectInstallPlan(plan), /already exist/);
  await assert.rejects(applyInstallPlan(plan, { confirm: true }), /already exist/);

  assert.equal(await readFile(path.join(targetPath, '.github', 'copilot-instructions.md'), 'utf8'), 'owner content\n');
  assert.deepEqual(await readdir(targetPath), ['.github']);
});

test('inspection refuses symbolic-link project paths and selected .github directories', async (t) => {
  const targetPath = await makeProjectDirectory();
  const outsidePath = await makeProjectDirectory();
  const rootLink = `${targetPath}-link`;
  const parentLink = `${targetPath}-parent-link`;
  t.after(async () => {
    await rm(targetPath, { recursive: true, force: true });
    await rm(outsidePath, { recursive: true, force: true });
    await rm(rootLink, { recursive: true, force: true });
    await rm(parentLink, { recursive: true, force: true });
  });

  try {
    await symlink(targetPath, rootLink, 'junction');
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error?.code)) {
      t.skip(`Junction creation is unavailable: ${error.code}`);
      return;
    }
    throw error;
  }

  const rootPlan = createInstallPlan({ projectName: 'Root Link', targetPath: rootLink, agents: ['codex'] });
  await assert.rejects(inspectInstallPlan(rootPlan), /Refusing symbolic-link or junction directory/);

  const nestedProjectPath = path.join(targetPath, 'project');
  await mkdir(nestedProjectPath);
  await symlink(targetPath, parentLink, 'junction');
  const ancestorPlan = createInstallPlan({
    projectName: 'Ancestor Link',
    targetPath: path.join(parentLink, 'project'),
    agents: ['codex']
  });
  await assert.rejects(inspectInstallPlan(ancestorPlan), /Refusing symbolic-link or junction directory/);

  const githubLink = path.join(targetPath, '.github');
  await symlink(outsidePath, githubLink, 'junction');
  const parentPlan = createInstallPlan({ projectName: 'Parent Link', targetPath, agents: ['copilot'] });
  await assert.rejects(inspectInstallPlan(parentPlan), /Refusing symbolic-link or junction directory/);
  assert.deepEqual(await readdir(outsidePath), []);
});
