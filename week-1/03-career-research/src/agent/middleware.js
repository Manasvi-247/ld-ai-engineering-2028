import { createMiddleware, ToolMessage } from "langchain";
import { classifySearchMessage } from "../research/evidence.js";
import { SEARCH_TOOL_NAME } from "../tools/searchTool.js";
import { formatSeconds, oneLine } from "../utils/logger.js";

/**
 * Agent middleware. Both read a per-request `trace` object from the run
 * context (see createTrace), because the agent itself is shared by every
 * request and must hold no request state.
 */

export const SEARCH_LIMIT_MESSAGE =
  "Search limit reached for this request. Do not search again. Write the final answer now, " +
  "using only the search results you already have.";

/**
 * Per-request state shared by every agent run in one HTTP request: the search
 * budget, counters for the summary line and the logger for live trace output.
 */
export function createTrace({ id, logger, maxSearches, now = performance.now.bind(performance) }) {
  return { id, logger, maxSearches, now, startedAt: now(), searches: 0, blockedSearches: 0, modelCalls: 0 };
}

function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? "" : "es"}`;
}

/**
 * Enforces the per-request search budget. Calls over the budget never reach
 * Tavily; the model gets a normal tool result telling it to answer now.
 *
 * The built-in toolCallLimitMiddleware counts per run (a retry run would get a
 * fresh budget), and when every call in a turn is over the limit it ends the
 * run on a tool message with no final answer. Returning a tool message here
 * keeps the loop going to a written answer.
 */
export function searchBudgetMiddleware() {
  return createMiddleware({
    name: "SearchBudgetMiddleware",
    wrapToolCall: async (request, handler) => {
      const { trace } = request.runtime.context;
      if (request.toolCall.name !== SEARCH_TOOL_NAME) {
        return handler(request);
      }
      if (trace.searches >= trace.maxSearches) {
        trace.blockedSearches += 1;
        return new ToolMessage({
          content: SEARCH_LIMIT_MESSAGE,
          tool_call_id: request.toolCall.id,
          name: SEARCH_TOOL_NAME,
          status: "error",
          artifact: { searchBlocked: true },
        });
      }
      trace.searches += 1;
      return handler(request);
    },
  });
}

function describeSearchResult(message, maxSearches) {
  const { kind, urls, error } = classifySearchMessage(message);
  if (kind === "blocked") {
    return `blocked, limit of ${maxSearches} searches reached`;
  }
  if (kind === "failed") {
    return `failed: ${oneLine(error, 80)}`;
  }
  return `${urls.length} result${urls.length === 1 ? "" : "s"}`;
}

/**
 * Prints each model call and search to the terminal as it happens, with
 * timings. Only metadata is logged: queries, result counts and short error
 * messages, never page contents or keys.
 */
export function traceMiddleware() {
  return createMiddleware({
    name: "TraceMiddleware",
    wrapModelCall: async (request, handler) => {
      const { trace } = request.runtime.context;
      trace.modelCalls += 1;
      const step = trace.modelCalls;
      trace.logger.agent(trace.id, `step ${step} · model thinking…`);

      const started = trace.now();
      const response = await handler(request);
      const elapsed = formatSeconds(trace.now() - started);
      const calls = response?.tool_calls?.length ?? 0;
      const outcome = calls > 0 ? `requested ${plural(calls, "search")}` : "final answer written";
      trace.logger.agent(trace.id, `step ${step} · ${outcome} (${elapsed})`);
      return response;
    },
    wrapToolCall: async (request, handler) => {
      const { trace } = request.runtime.context;
      const { name, args } = request.toolCall;
      trace.logger.tool(trace.id, `${name} → "${oneLine(args?.query ?? "", 100)}"`);

      const started = trace.now();
      const result = await handler(request);
      const elapsed = formatSeconds(trace.now() - started);
      const summary = ToolMessage.isInstance(result) ? describeSearchResult(result, trace.maxSearches) : "done";
      trace.logger.tool(trace.id, `${name} ← ${summary} (${elapsed})`);
      return result;
    },
  });
}
