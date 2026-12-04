import { spawnSync } from "node:child_process";

export function verifyAgent(name, { spawn = spawnSync } = {}) {
  const probes = {
    codex: ["codex", ["--version"]],
    copilot: ["copilot", ["--version"]],
    claude: ["claude", ["--version"]]
  };
  const probe = probes[name];
  if (!probe) return { name, status: "UNSUPPORTED", verified: false, reason: "No verification contract exists for this agent." };
  let result;
  try {
    result = spawn(process.platform === "win32" ? "where.exe" : "which", [probe[0]], { encoding: "utf8", windowsHide: true });
  } catch {
    return { name, status: "UNAVAILABLE", verified: false, reason: "Command could not be resolved." };
  }
  if (result.status !== 0) return { name, status: "UNAVAILABLE", verified: false, reason: "Command is not installed or not on PATH." };
  try {
    const version = spawn(probe[0], probe[1], { encoding: "utf8", windowsHide: true });
    if (version.status === 0) {
      return {
        name,
        status: "FUNCTIONAL_COMMAND_VERIFIED",
        verified: true,
        version: String(version.stdout || version.stderr || "").trim().slice(0, 300)
      };
    }
  } catch {}
  return { name, status: "NOT_VERIFIED", verified: false, reason: "Command resolved but a harmless version probe failed." };
}

export function verifyAgents(names = ["codex", "copilot", "claude"], options = {}) {
  return Object.fromEntries(names.map((name) => [name, verifyAgent(name, options)]));
}
