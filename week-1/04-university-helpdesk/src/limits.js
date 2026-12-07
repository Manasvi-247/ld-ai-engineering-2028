/**
 * Hard limits for one POST /helpdesk/chat request, enforced in code rather
 * than only asked for in the prompt.
 *
 * Model-call budget per request (at most 6):
 * - first agent run: at most MODEL_CALLS_PER_RUN (5)
 * - a retry run happens only when the first run made no tool call at all, so
 *   that run used exactly 1 model call: 1 + 5 = 6
 *
 * Tool-call budget: MAX_TOOL_CALLS_PER_REQUEST, shared by every run in the
 * request, so a retry can never add extra lookups.
 */
export const LIMITS = Object.freeze({
  /** Longest accepted prompt, in characters after trimming. */
  MAX_PROMPT_LENGTH: 1000,
  MAX_TOOL_CALLS_PER_REQUEST: 6,
  MODEL_CALLS_PER_RUN: 5,
  /** Safety net for the agent graph itself; the call limits above stop it first. */
  RECURSION_LIMIT: 25,
  MODEL_MAX_RETRIES: 1,
});
