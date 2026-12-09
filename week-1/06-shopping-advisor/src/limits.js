/**
 * Hard limits, enforced in code rather than only asked for in the prompt.
 *
 * Model-call budget per POST /shopping/chat request (at most 12):
 * - first agent run: at most MODEL_CALLS_PER_RUN (6)
 * - at most one retry run per request (price guard or stock guard): another 6
 *
 * Tool-call budget: MAX_TOOL_CALLS_PER_REQUEST in total, of which at most
 * MAX_SEARCHES_PER_REQUEST web searches. Both are shared by every run in the
 * request, so a retry can never add extra calls.
 */
export const LIMITS = Object.freeze({
  /** Longest accepted prompt, in characters after trimming. */
  MAX_PROMPT_LENGTH: 1000,
  MAX_TOOL_CALLS_PER_REQUEST: 8,
  MAX_SEARCHES_PER_REQUEST: 2,
  MODEL_CALLS_PER_RUN: 6,
  /** Safety net for the agent graph itself; the call limits above stop it first. */
  RECURSION_LIMIT: 30,
  SEARCH_RESULTS: 5,
  SEARCH_TIMEOUT_MS: 15_000,
  MODEL_MAX_RETRIES: 1,
});

/** Validation rules for the catalogue tools' arguments. */
export const STORE_RULES = Object.freeze({
  /** Largest budget or maxPrice accepted, in INR (1 crore): a sanity cap, not a store rule. */
  MAX_AMOUNT: 10_000_000,
  MIN_RAM_GB: 1,
  MAX_RAM_GB: 128,
  /** Most units of one product in a bundle line. */
  MAX_QUANTITY: 10,
  /** Most lines in one bundle. */
  MAX_BUNDLE_ITEMS: 10,
  MAX_NAME_LENGTH: 100,
});
