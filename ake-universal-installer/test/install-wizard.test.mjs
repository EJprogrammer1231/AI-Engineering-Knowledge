import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runInstallWizard } from '../src/install-wizard.mjs';

async function makeProjectDirectory() {
  return mkdtemp(path.join(os.tmpdir(), 'ake-wizard-test-'));
}

test('wizard previews the selected files and writes nothing when confirmation is declined', async (t) => {
  const targetPath = await makeProjectDirectory();
  t.after(() => rm(targetPath, { recursive: true, force: true }));
  const answers = ['Demo App', targetPath, '1,3', 'n'];
  let output = '';
  const result = await runInstallWizard({
    ask: async () => answers.shift(),
    write: (text) => { output += text; }
  });

  assert.equal(result.status, 'CANCELLED');
  assert.match(output, /Project: Demo App/);
  assert.match(output, /AGENTS\.md/);
  assert.match(output, /CLAUDE\.md/);
  assert.deepEqual(await readdir(targetPath), []);
});

test('wizard can be cancelled before collecting setup details', async () => {
  let output = '';
  const result = await runInstallWizard({
    ask: async () => 'q',
    write: (text) => { output += text; }
  });

  assert.equal(result.status, 'CANCELLED');
  assert.match(output, /No project files were written/);
});

test('wizard creates the previewed files only after affirmative confirmation', async (t) => {
  const targetPath = await makeProjectDirectory();
  t.after(() => rm(targetPath, { recursive: true, force: true }));
  const answers = ['API Project', targetPath, '2', 'yes'];
  let output = '';
  const result = await runInstallWizard({
    ask: async () => answers.shift(),
    write: (text) => { output += text; }
  });

  assert.equal(result.status, 'INSTALLED');
  assert.deepEqual(result.createdFiles, ['.github/copilot-instructions.md']);
  assert.match(output, /Install complete/);
  assert.match(await readFile(path.join(targetPath, '.github', 'copilot-instructions.md'), 'utf8'), /API Project/);
});
