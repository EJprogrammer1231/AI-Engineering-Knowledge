import { applyInstallPlan, createInstallPlan, inspectInstallPlan } from './install.mjs';

const AGENT_CHOICES = Object.freeze([
  ['codex', 'OpenAI Codex', 'AGENTS.md'],
  ['copilot', 'GitHub Copilot', '.github/copilot-instructions.md'],
  ['claude', 'Claude Code', 'CLAUDE.md']
]);

function parseAgentSelection(answer) {
  const choices = answer.split(',').map((choice) => choice.trim()).filter(Boolean);
  if (choices.length === 0) throw new Error('Select at least one agent by entering its number.');

  const agents = choices.map((choice) => {
    if (!/^[1-3]$/u.test(choice)) throw new Error(`Unknown agent selection: ${choice}. Enter numbers 1, 2, or 3.`);
    return AGENT_CHOICES[Number(choice) - 1][0];
  });
  if (new Set(agents).size !== agents.length) throw new Error('Each agent can be selected only once.');
  return agents;
}

function createPreview(plan) {
  const lines = [
    '',
    'AKE installation preview',
    `Project: ${plan.projectName}`,
    `Project folder: ${plan.targetPath}`,
    'Selected agents:',
    ...plan.agents.map((agent) => `- ${AGENT_CHOICES.find(([key]) => key === agent)[1]}`),
    '',
    'Files to create:'
  ];

  for (const file of plan.files) {
    lines.push('', `--- ${file.relativePath} (${file.label}) ---`, file.contents.trimEnd());
  }

  lines.push(
    '',
    'Only the listed project-local instruction files will be created.',
    'Existing selected files are never overwritten. AI agent applications, global settings, dependencies, and AKE knowledge files are not installed.',
    ''
  );
  return `${lines.join('\n')}\n`;
}

export async function runInstallWizard({ ask, write = (text) => process.stdout.write(text) } = {}) {
  if (typeof ask !== 'function') throw new TypeError('An interactive prompt function is required.');
  const cancel = () => {
    write('Installation cancelled. No project files were written.\n');
    return { status: 'CANCELLED' };
  };

  const projectName = await ask('Project name (or q to cancel): ');
  if (projectName.trim().toLowerCase() === 'q') return cancel();

  const targetPath = await ask('Absolute path to the existing project folder (or q to cancel): ');
  if (targetPath.trim().toLowerCase() === 'q') return cancel();

  write('\nChoose one or more AI agents (comma-separated numbers):\n');
  for (let index = 0; index < AGENT_CHOICES.length; index += 1) {
    const [, label, relativePath] = AGENT_CHOICES[index];
    write(`  ${index + 1}. ${label} → ${relativePath}\n`);
  }
  write('  q. Cancel\n');
  const agentAnswer = await ask('Agents: ');
  if (agentAnswer.trim().toLowerCase() === 'q') return cancel();

  const agents = parseAgentSelection(agentAnswer);
  const plan = createInstallPlan({ projectName, targetPath: targetPath.trim(), agents });
  await inspectInstallPlan(plan);
  write(createPreview(plan));

  const confirmation = await ask('Create these files? [y/N]: ');
  if (!['y', 'yes'].includes(confirmation.trim().toLowerCase())) return cancel();

  const result = await applyInstallPlan(plan, { confirm: true });
  write(`\nInstall complete. Created: ${result.createdFiles.join(', ')}\n`);
  write('Commit the selected instruction files if the other project developers should receive them.\n');
  return result;
}
