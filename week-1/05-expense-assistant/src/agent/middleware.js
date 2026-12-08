import { createMiddleware, ToolInvocationError, ToolMessage } from "langchain";
import { formatArgs } from "../tools/defineTool.js";
import { formatSeconds, oneLine, plural } from "../utils/logger.js";

/**
 * Agent middleware. Both read a per-request `trace` object from the run
 * context (see createTrace), because the agent itself is shared by every
 * request and must hold no request state.
 */

export const TOOL_LIMIT_MESSAGE =
  "Tool call limit reached for this question. Do not call any tool again. Write the final answer now, " +
  "using only the tool results you already have.";

/**
 * Per-request state shared by every agent run in one HTTP request: the
 * tool-call budget, counters for the summary line and the logger.
 */
export function createTrace({ id, logger, maxToolCalls, now = performance.now.bind(performance) }) {
  return { id, logger, maxToolCalls, now, startedAt: now(), toolCalls: 0, blockedToolCalls: 0, modelCalls: 0 };
}

/**
 * Enforces the per-request tool-call budget. Calls over the budget never run
 * the tool; the model gets a normal tool result telling it to answer now, so
 * the loop still ends with a written answer.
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
      const { name, args, id } = request.toolCall;
      if (trace.toolCalls >= trace.maxToolCalls) {
        trace.blockedToolCalls += 1;
        trace.logger.tool(trace.id, `${name} ${formatArgs(args)} → blocked, limit of ${trace.maxToolCalls} tool calls reached`);
        return new ToolMessage({
          content: TOOL_LIMIT_MESSAGE,
          tool_call_id: id,
          name,
          status: "error",
          artifact: { toolBlocked: true },
        });
      }
      trace.toolCalls += 1;
      return handler(request);
    },
  });
}

/**
 * Prints each model step to the terminal as it happens, with timings. Tool
 * executions are logged by the tool callback itself; this middleware only
 * adds a line when a call is rejected before reaching it (invalid arguments).
 * Only metadata is logged, never keys.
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
      try {
        return await handler(request);
      } catch (error) {
        const { trace } = request.runtime.context;
        const { name, args } = request.toolCall;
        const reason = ToolInvocationError.isInstance(error) ? "invalid arguments" : oneLine(error?.message ?? "error", 80);
        trace.logger.tool(trace.id, `${name} ${formatArgs(args)} → rejected: ${reason}`);
        throw error;
      }
    },
  });
}
