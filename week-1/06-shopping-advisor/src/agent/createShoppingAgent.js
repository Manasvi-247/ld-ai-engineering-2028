import { createAgent, modelCallLimitMiddleware } from "langchain";
import { LIMITS } from "../limits.js";
import { SYSTEM_PROMPT } from "../prompts/shoppingPrompt.js";
import { toolBudgetMiddleware, traceMiddleware } from "./middleware.js";

/**
 * Builds the shopping agent: the chat model, all five tools (four custom
 * tools and web search) registered with one agent, the system prompt and the
 * middleware that enforces limits and prints the trace. The agent alone
 * decides which tools a question needs; there is no keyword routing.
 *
 * Middleware order matters for wrapToolCall: the first entry is outermost, so
 * the trace sees every requested call, including blocked ones and invalid
 * ones zod rejects. modelCallLimitMiddleware throws (exitBehavior "error")
 * once a run reaches its model-call limit; the advisor turns that into a 502.
 */
export function createShoppingAgent({ model, tools }) {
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
 * Wraps the agent in the function the advisor calls. Returns the full message
 * list of the run; the advisor reads the evidence and the final answer from it
 * and never sends it to the client.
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
