import { createArrayMemory } from "./arrayMemory.js";
import { createHistoryService } from "./historyService.js";
import { createStatelessMemory } from "./statelessMemory.js";

const FACTORIES = Object.freeze({
  stateless: createStatelessMemory,
  array: createArrayMemory,
  map: createHistoryService,
});

export const MEMORY_MODES = Object.freeze(Object.keys(FACTORIES));

/** One-line explanation printed at startup, so the terminal always says which stage is running. */
export const MEMORY_MODE_SUMMARY = Object.freeze({
  stateless: "system prompt + current prompt only; nothing is stored",
  array: "ONE array shared by every conversation (unsafe on purpose: shows cross-conversation leakage)",
  map: "Map keyed by conversationId; each conversation has its own history, kept in RAM until restart",
});

/** Builds the memory for a stage. All three share one interface: get, append, count, getSummary, setSummary, clear. */
export function createMemory(mode) {
  const factory = FACTORIES[mode];
  if (!factory) {
    throw new TypeError(`Unknown memory mode "${mode}". Expected one of ${MEMORY_MODES.join(", ")}.`);
  }
  return factory();
}
