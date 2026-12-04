import { eventToCaptureInput, normalizeProviderEvent } from "./event-contract.mjs";

export async function captureCopilotEvent(updater, input) {
  const event = normalizeProviderEvent(input, "copilot");
  return updater.captureProviderEvent(eventToCaptureInput(event));
}
