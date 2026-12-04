import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createUpdater } from "./updater.mjs";
import { captureCopilotEvent } from "./adapters/copilot.mjs";
import { captureCodexEvent } from "./adapters/codex.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const updater = createUpdater(root);
const [command, ...args] = process.argv.slice(2);

try {
  if (command === "index") console.log(JSON.stringify({ indexed: await updater.rebuildIndex() }));
  else if (command === "search") console.log(JSON.stringify(await updater.search(args.join(" "))));
  else if (command === "capture") {
    const input = JSON.parse(await readFile(args[0], "utf8"));
    console.log(JSON.stringify(await updater.capture(input), null, 2));
  } else if (command === "capture-provider") {
    const event = JSON.parse(await readFile(args[1], "utf8"));
    const capture = args[0] === "copilot" ? captureCopilotEvent : args[0] === "codex" ? captureCodexEvent : null;
    if (!capture) throw new Error("Provider must be copilot or codex.");
    console.log(JSON.stringify(await capture(updater, event), null, 2));
  } else if (command === "rollback") console.log(JSON.stringify(await updater.rollback(args[0]), null, 2));
  else if (command === "watch") {
    console.error(`Watching ${root} for canonical Markdown changes. Press Ctrl+C to stop.`);
    await updater.watch({ onChange: (event) => console.error(JSON.stringify(event)) });
  } else {
    console.error("Usage: node src/cli.mjs <index|search <query>|capture <json-file>|capture-provider <copilot|codex> <event.json>|rollback <update-id>|watch>");
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
