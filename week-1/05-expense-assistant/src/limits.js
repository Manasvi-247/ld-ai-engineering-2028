/**
 * Hard limits, enforced in code rather than only asked for in the prompt.
 *
 * Model-call budget per POST /expenses/chat request (at most 10):
 * - first agent run: at most MODEL_CALLS_PER_RUN (5)
 * - at most one retry run per request (grounding guard or numbers guard,
 *   whichever fires first): at most another 5
 *
 * Tool-call budget: MAX_TOOL_CALLS_PER_REQUEST, shared by every run in the
 * request, so a retry can never add extra tool calls.
 */
export const LIMITS = Object.freeze({
  /** Longest accepted prompt, in characters after trimming. */
  MAX_PROMPT_LENGTH: 1000,
  MAX_TOOL_CALLS_PER_REQUEST: 8,
  MODEL_CALLS_PER_RUN: 5,
  /** Safety net for the agent graph itself; the call limits above stop it first. */
  RECURSION_LIMIT: 25,
  MODEL_MAX_RETRIES: 1,
});

/** Rules for amounts and for the add_expense confirmation flow. */
export const EXPENSE_RULES = Object.freeze({
  /** Largest single amount accepted for add_expense or a proposed purchase, in INR. */
  MAX_AMOUNT: 1_000_000,
  MAX_NOTE_LENGTH: 100,
  /** How long a pending add_expense change can be confirmed. */
  CONFIRMATION_TTL_MS: 5 * 60 * 1000,
  /** Pending changes kept at once; the oldest is dropped beyond this. */
  MAX_PENDING_CHANGES: 50,
});
