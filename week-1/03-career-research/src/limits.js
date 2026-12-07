/**
 * Hard limits for one POST /career/analyze request, enforced in code rather
 * than only asked for in the prompt.
 *
 * Model-call budget per request (at most 6):
 * - first agent run: at most MODEL_CALLS_PER_RUN (4)
 * - if that run made no search it used exactly 1 model call, and one retry run
 *   is allowed (at most 4 more): 1 + 4 = 5
 * - plus at most one format revision call: 5 + 1 = 6
 *
 * Search budget per request: MAX_SEARCHES_PER_REQUEST, shared by every run in
 * the request, so a retry can never add extra searches.
 */
export const LIMITS = Object.freeze({
  MAX_SEARCHES_PER_REQUEST: 3,
  MODEL_CALLS_PER_RUN: 4,
  /** Safety net for the agent graph itself; the call limits above stop it first. */
  RECURSION_LIMIT: 25,
  SEARCH_RESULTS: 5,
  SEARCH_TIMEOUT_MS: 15_000,
  MODEL_MAX_RETRIES: 1,
  CACHE_MAX_ENTRIES: 50,
});
