import { createMiddleware, ToolInvocationError, ToolMessage } from "langchain";
import { classifySearchMessage } from "../advisor/evidence.js";
import { SEARCH_TOOL_NAME } from "../tools/searchTool.js";
import { formatArgs, formatSeconds, oneLine, plural } from "../utils/logger.js";

/**
 * Agent middleware. Both read a per-request `trace` object from the run
 * context (see createTrace), because the agent itself is shared by every
 * request and must hold no request state.
 */

export const TOOL_LIMIT_MESSAGE =
  "Tool call limit reached for this question. Do not call any tool again. Write the final answer now, " +
  "using only the tool results you already have.";

export const SEARCH_LIMIT_MESSAGE =
  "Web search limit reached for this question. Do not search again. Write the final answer now, " +
  "using only the results you already have.";

/**
 * Per-request state shared by every agent run in one HTTP request: the
 * tool-call and web-search budgets, counters for the summary line and the
 * logger.
 */
export function createTrace({ id, logger, maxToolCalls, maxSearches, now = performance.now.bind(performance) }) {
  return {
    id,
    logger,
    maxToolCalls,
    maxSearches,
    now,
    startedAt: now(),
    toolCalls: 0,
    searches: 0,
    blockedToolCalls: 0,
    modelCalls: 0,
  };
}

function blocked(toolCall, content, reason) {
  return new ToolMessage({
    content,
    tool_call_id: toolCall.id,
    name: toolCall.name,
    status: "error",
    artifact: { toolBlocked: true, reason },
  });
}

/**
 * Enforces both per-request budgets: at most `maxToolCalls` tool calls in
 * total, of which at most `maxSearches` web searches. Calls over a budget
 * never reach the tool (or Tavily); the model gets a normal tool result
 * telling it to answer now, so the loop still ends with a written answer.
 *
 * The built-in toolCallLimitMiddleware counts per run (the retry run would get
 * a fresh budget), and when every call in a turn is over the limit it ends the
 * run on a tool message with no final answer. Returning a tool message here
 * avoids both.
 */
export function toolBudgetMiddleware() {
  return createMiddleware({
    name: "ToolBudgetMiddleware",
    wrapToolCall: async (request, handler) => {
      const { trace } = request.runtime.context;
      const { toolCall } = request;
      const isSearch = toolCall.name === SEARCH_TOOL_NAME;

      if (trace.toolCalls >= trace.maxToolCalls) {
        trace.blockedToolCalls += 1;
        return blocked(toolCall, TOOL_LIMIT_MESSAGE, `limit of ${plural(trace.maxToolCalls, "tool call")} reached`);
      }
      if (isSearch && trace.searches >= trace.maxSearches) {
        trace.blockedToolCalls += 1;
        return blocked(toolCall, SEARCH_LIMIT_MESSAGE, `limit of ${plural(trace.maxSearches, "web search", "web searches")} reached`);
      }
      trace.toolCalls += 1;
      if (isSearch) {
        trace.searches += 1;
      }
      return handler(request);
    },
  });
}

function describeSearch(message) {
  const { kind, urls, error } = classifySearchMessage(message);
  return kind === "failed" ? `failed: ${oneLine(error, 80)}` : plural(urls.length, "result");
}

/**
 * Prints each model step and tool outcome to the terminal as it happens, with
 * timings. Custom tools log their own execution (see defineTool); this
 * middleware adds the line for web searches (query, result count or failure),
 * for calls a budget blocked and for calls rejected before reaching the tool
 * (invalid arguments). Only metadata is logged, never page contents or keys.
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
      const outcome = calls > 0 ? `requested ${plural(calls, "tool call")}` : "final answer written";
      trace.logger.agent(trace.id, `step ${step} · ${outcome} (${elapsed})`);
      return response;
    },
    wrapToolCall: async (request, handler) => {
      const { trace } = request.runtime.context;
      const { name, args } = request.toolCall;
      const isSearch = name === SEARCH_TOOL_NAME;
      const shownArgs = formatArgs(isSearch ? { query: args?.query } : args);
      const started = trace.now();

      let result;
      try {
        result = await handler(request);
      } catch (error) {
        const reason = ToolInvocationError.isInstance(error) ? "invalid arguments" : oneLine(error?.message ?? "error", 80);
        trace.logger.tool(trace.id, `${name} ${shownArgs} → rejected: ${reason}`);
        throw error;
      }

      if (result?.artifact?.toolBlocked) {
        trace.logger.tool(trace.id, `${name} ${shownArgs} → blocked, ${result.artifact.reason}`);
      } else if (isSearch && ToolMessage.isInstance(result)) {
        trace.logger.tool(trace.id, `${name} ${shownArgs} → ${describeSearch(result)} (${formatSeconds(trace.now() - started)})`);
      }
      return result;
    },
  });
}
