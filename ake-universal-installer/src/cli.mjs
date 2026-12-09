#!/usr/bin/env node

import path from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { runInstallWizard } from './install-wizard.mjs';

const HOSTS = new Set(['codex', 'copilot', 'claude', 'all']);
const INPUT_KEYS = new Set(['source', 'target', 'preflight', 'host']);
const USAGE = [
  'Usage:',
  '  ake install',
  '  ake connect --source <absolute-checkout-path> [--target <absolute-project-path>] [--preflight] [--host codex|copilot|claude|all]',
  '',
  'install starts the interactive project setup wizard. connect remains selection-only.'
].join('\n');

export class InputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InputError';
  }
}

function isAbsolutePath(value) {
  if (path.posix.isAbsolute(value)) return true;

  if (!path.win32.isAbsolute(value)) return false;

  // A drive-rooted path or a UNC share is absolute independently of the
  // current drive. A path rooted only on the current drive is not.
  const root = path.win32.parse(value).root;
  return /^[a-zA-Z]:\\$/.test(root) || /^\\\\[^\\]+\\[^\\]+\\$/.test(root);
}

function validatePath(value, label, required) {
  if (value === undefined || value === null) {
    if (required) throw new InputError(`--${label} is required.`);
    return null;
  }

  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value || value.includes('\0')) {
    throw new InputError(`--${label} must be a non-empty path without surrounding whitespace or NUL characters.`);
  }

  if (!isAbsolutePath(value)) {
    throw new InputError(`--${label} must be an absolute path.`);
  }

  return value;
}

/**
 * Syntactically selects paths only. This function deliberately performs no
 * filesystem, package, host-config, process, or network operations.
 */
export function connect(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new InputError('Connect options must be an object.');
  }

  for (const key of Object.keys(input)) {
    if (!INPUT_KEYS.has(key)) throw new InputError(`Unknown option: ${key}.`);
  }

  const sourcePath = validatePath(input.source, 'source', true);
  const targetPath = validatePath(input.target, 'target', false);

  if (input.preflight !== undefined && typeof input.preflight !== 'boolean') {
    throw new InputError('--preflight must be a boolean flag.');
  }

  if (input.host !== undefined && !HOSTS.has(input.host)) {
    throw new InputError('--host must be codex, copilot, claude, or all.');
  }

  const inspectionRequested = input.preflight === true || input.host !== undefined;

  return {
    selectionStatus: 'CONNECT_SELECTED',
    sourcePath,
    targetPath,
    preflightStatus: inspectionRequested ? 'PREFLIGHT_INCOMPLETE' : null,
    dependencyStatus: 'DEPENDENCIES_UNKNOWN',
    hostStatus: input.host === undefined ? 'HOST_CONFIG_NOT_REQUESTED' : 'HOST_CONFIG_UNSUPPORTED'
  };
}

function parseArguments(args) {
  if (args[0] !== 'connect') {
    throw new InputError('The connect command is required.');
  }

  const options = {};
  const seen = new Set();

  for (let index = 1; index < args.length; index += 1) {
    const flag = args[index];
    if (!['--source', '--target', '--preflight', '--host'].includes(flag)) {
      throw new InputError(`Unknown option: ${flag}.`);
    }
    if (seen.has(flag)) throw new InputError(`Option ${flag} may be supplied only once.`);
    seen.add(flag);

    if (flag === '--preflight') {
      options.preflight = true;
      continue;
    }

    const value = args[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new InputError(`Option ${flag} requires a value.`);
    }
    index += 1;

    if (flag === '--source') options.source = value;
    if (flag === '--target') options.target = value;
    if (flag === '--host') options.host = value;
  }

  return options;
}

export async function main(args, { stdout = process.stdout, stderr = process.stderr, ask } = {}) {
  let terminal;
  try {
    if (args[0] === '--help' || args[0] === '-h') {
      stdout.write(`${USAGE}\n`);
      return 0;
    }

    if (args[0] === 'install') {
      if (args.length !== 1) throw new InputError('The install wizard does not accept command-line options.');
      let prompt = ask;
      if (!prompt) {
        terminal = createInterface({ input: process.stdin, output: stdout });
        const inputLines = terminal[Symbol.asyncIterator]();
        prompt = async (question) => {
          stdout.write(question);
          const line = await inputLines.next();
          return line.done ? '' : line.value;
        };
      }
      await runInstallWizard({ ask: prompt, write: (text) => stdout.write(text) });
      return 0;
    }

    const result = connect(parseArguments(args));
    stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result.preflightStatus === 'PREFLIGHT_INCOMPLETE' ? 2 : 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid input.';
    stderr.write(`${message}\n${USAGE}\n`);
    return 2;
  } finally {
    terminal?.close();
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main(process.argv.slice(2));
}
