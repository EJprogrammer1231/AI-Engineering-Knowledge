import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { connect, main } from '../src/cli.mjs';

test('connect accepts an absolute source without checking whether it exists', () => {
  const result = connect({ source: 'Z:\\ake-checkout-that-does-not-exist' });

  assert.equal(result.selectionStatus, 'CONNECT_SELECTED');
  assert.equal(result.sourcePath, 'Z:\\ake-checkout-that-does-not-exist');
  assert.equal(result.targetPath, null);
  assert.equal(result.dependencyStatus, 'DEPENDENCIES_UNKNOWN');
  assert.equal(result.preflightStatus, null);
  assert.equal(result.hostStatus, 'HOST_CONFIG_NOT_REQUESTED');
});

test('connect accepts an optional absolute target path without inspecting it', () => {
  const result = connect({ source: '/missing/checkout', target: '/missing/project' });

  assert.equal(result.selectionStatus, 'CONNECT_SELECTED');
  assert.equal(result.targetPath, '/missing/project');
});

test('connect rejects missing, relative, empty, and malformed paths', () => {
  for (const input of [
    {},
    { source: '' },
    { source: '   ' },
    { source: 'relative/path' },
    { source: 'C:drive-relative' },
    { source: 'C:\\bad\0path' },
    { source: '/valid/source', target: 'relative/target' }
  ]) {
    assert.throws(() => connect(input), { name: 'InputError' });
  }
});

test('requested dependency preflight fails closed without inspection', () => {
  const result = connect({ source: '/any/checkout', preflight: true });

  assert.equal(result.selectionStatus, 'CONNECT_SELECTED');
  assert.equal(result.preflightStatus, 'PREFLIGHT_INCOMPLETE');
  assert.equal(result.dependencyStatus, 'DEPENDENCIES_UNKNOWN');
  assert.equal(result.hostStatus, 'HOST_CONFIG_NOT_REQUESTED');
});

test('requested host preview is unsupported and remains incomplete', () => {
  const result = connect({ source: '/any/checkout', target: '/any/project', host: 'all' });

  assert.equal(result.selectionStatus, 'CONNECT_SELECTED');
  assert.equal(result.preflightStatus, 'PREFLIGHT_INCOMPLETE');
  assert.equal(result.hostStatus, 'HOST_CONFIG_UNSUPPORTED');
  assert.equal(result.dependencyStatus, 'DEPENDENCIES_UNKNOWN');
});

test('connect never implies later connection or runtime statuses', () => {
  const result = connect({ source: '/any/checkout' });

  for (const forbidden of ['CONNECTED', 'SERVER_STARTED', 'TOOLS_VISIBLE', 'FUNCTIONALLY_VERIFIED']) {
    assert.equal(Object.values(result).includes(forbidden), false);
  }
});

test('unrecognized input is rejected', () => {
  assert.throws(() => connect({ source: '/any/checkout', vendor: true }), { name: 'InputError' });
  assert.throws(() => connect({ source: '/any/checkout', host: 'unknown' }), { name: 'InputError' });
});

test('CLI prints a selection result and succeeds without preflight', async () => {
  let output = '';
  let errors = '';
  const code = await main(['connect', '--source', '/missing/checkout'], {
    stdout: { write: (value) => { output += value; } },
    stderr: { write: (value) => { errors += value; } }
  });

  assert.equal(code, 0);
  assert.equal(errors, '');
  assert.equal(JSON.parse(output).selectionStatus, 'CONNECT_SELECTED');
});

test('CLI reports an unavailable preflight with a non-zero exit code', async () => {
  let output = '';
  const code = await main(['connect', '--source', '/missing/checkout', '--preflight'], {
    stdout: { write: (value) => { output += value; } },
    stderr: { write: () => {} }
  });

  assert.equal(code, 2);
  assert.equal(JSON.parse(output).preflightStatus, 'PREFLIGHT_INCOMPLETE');
});

test('CLI requires the connect command and rejects other subcommands', async () => {
  for (const args of [[], ['unsupported'], ['vendor']]) {
    let errors = '';
    const code = await main(args, {
      stdout: { write: () => {} },
      stderr: { write: (value) => { errors += value; } }
    });
    assert.equal(code, 2);
    assert.notEqual(errors, '');
  }
});

test('CLI starts the interactive installer wizard', async () => {
  const targetPath = await mkdtemp(path.join(os.tmpdir(), 'ake-cli-test-'));
  try {
    let output = '';
    let errors = '';
    const answers = ['CLI Test', targetPath, '1', 'n'];
    const code = await main(['install'], {
      stdout: { write: (value) => { output += value; } },
      stderr: { write: (value) => { errors += value; } },
      ask: async () => answers.shift()
    });

    assert.equal(code, 0);
    assert.equal(errors, '');
    assert.match(output, /AKE installation preview/);
    assert.match(output, /Installation cancelled/);
  } finally {
    await rm(targetPath, { recursive: true, force: true });
  }
});
