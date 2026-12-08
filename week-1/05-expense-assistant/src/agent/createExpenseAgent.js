import { createAgent, modelCallLimitMiddleware } from "langchain";
import { LIMITS } from "../limits.js";
import { SYSTEM_PROMPT } from "../prompts/expensePrompt.js";
import { toolBudgetMiddleware, traceMiddleware } from "./middleware.js";

/**
 * Builds the expense agent: the chat model, all five tools registered with one
 * agent, the system prompt and the middleware that enforces limits and prints
 * the trace.
 *
 * Middleware order matters for wrapToolCall: the first entry is outermost, so
 * the trace sees every requested call, including invalid ones zod rejects.
 * modelCallLimitMiddleware throws (exitBehavior "error") once a run reaches
 * its model-call limit; the assistant turns that into a 502.
 */
export function createExpenseAgent({ model, tools }) {
  return createAgent({
    model,
    tools,
    systemPrompt: SYSTEM_PROMPT,
    middleware: [
      traceMiddleware(),
      toolBudgetMiddleware(),
      modelCallLimitMiddleware({ runLimit: LIMITS.MODEL_CALLS_PER_RUN, exitBehavior: "error" }),
    ],
  });
}

/**
 * Wraps the agent in the function the assistant calls. Returns the full
 * message list of the run; the assistant reads the evidence and the final
 * answer from it and never sends it to the client.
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
