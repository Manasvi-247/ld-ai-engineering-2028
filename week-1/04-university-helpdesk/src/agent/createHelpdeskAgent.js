import { createAgent, modelCallLimitMiddleware } from "langchain";
import { LIMITS } from "../limits.js";
import { SYSTEM_PROMPT } from "../prompts/helpdeskPrompt.js";
import { toolBudgetMiddleware, traceMiddleware } from "./middleware.js";

/**
 * Builds the helpdesk agent: the chat model, the one university tool, the
 * system prompt and the middleware that enforces limits and prints the trace.
 *
 * Middleware order matters for wrapToolCall: the first entry is outermost, so
 * the trace sees every requested call, including invalid ones the tool
 * rejects. modelCallLimitMiddleware throws (exitBehavior "error") once a run
 * reaches its model-call limit; the helpdesk turns that into a 502.
 */
export function createHelpdeskAgent({ model, universityTool }) {
  return createAgent({
    model,
    tools: [universityTool],
    systemPrompt: SYSTEM_PROMPT,
    middleware: [
      traceMiddleware(),
      toolBudgetMiddleware(),
      modelCallLimitMiddleware({ runLimit: LIMITS.MODEL_CALLS_PER_RUN, exitBehavior: "error" }),
    ],
  });
}

/**
 * Wraps the agent in the function the helpdesk calls. Returns the full message
 * list of the run; the helpdesk reads the evidence and the final answer from
 * it and never sends it to the client.
 */
export function createAgentRunner(agent) {
  return async function runAgent({ messages, trace, signal }) {
    const result = await agent.invoke(
      { messages },
      { context: { trace }, signal, recursionLimit: LIMITS.RECURSION_LIMIT },
    );
    return result.messages;
  };
}
