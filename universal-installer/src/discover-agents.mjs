import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const AGENTS = {
  codex: {
    commands: ["codex"],
    configDirectories: [".codex"]
  },
  copilot: {
    commands: ["copilot", "github-copilot"],
    configDirectories: [".copilot"]
  },
  claude: {
    commands: ["claude"],
    configDirectories: [".claude"]
  }
};

export function discoverAgents({ home = process.env.USERPROFILE || process.env.HOME || "", spawn = spawnSync } = {}) {
  const results = {};
  for (const [name, adapter] of Object.entries(AGENTS)) {
    let commandFound = false;
    for (const command of adapter.commands) {
      const probe = spawn(process.platform === "win32" ? "where.exe" : "which", [command], { encoding: "utf8", windowsHide: true });
      if (probe.status === 0 && typeof probe.stdout === "string" && probe.stdout.trim()) {
        commandFound = true;
        break;
      }
    }
    const configDirectories = adapter.configDirectories
      .map((directory) => path.join(home, directory))
      .filter((directory) => existsSync(directory));
    results[name] = {
      detected: commandFound || configDirectories.length > 0,
      commandFound,
      configFound: configDirectories.length > 0,
      configDirectories,
      integrationStatus: "NOT_VERIFIED"
    };
  }
  return results;
}
