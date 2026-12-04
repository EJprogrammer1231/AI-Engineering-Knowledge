import { eventToCaptureInput, normalizeProviderEvent } from "./event-contract.mjs";

export async function captureCodexEvent(updater, input) {
  const event = normalizeProviderEvent(input, "codex");
  return updater.captureProviderEvent(eventToCaptureInput(event));
}
