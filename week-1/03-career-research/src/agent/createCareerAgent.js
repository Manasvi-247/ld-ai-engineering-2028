import { createAgent, modelCallLimitMiddleware } from "langchain";
import { LIMITS } from "../limits.js";
import { SYSTEM_PROMPT } from "../prompts/careerPrompt.js";
import { searchBudgetMiddleware, traceMiddleware } from "./middleware.js";

/**
 * Builds the research agent: the chat model, the search tool, the system
 * prompt and the middleware that enforces limits and prints the live trace.
 *
 * Middleware order matters for wrapToolCall: the first entry is outermost, so
 * the trace logs every requested search, including ones the budget refuses.
 * modelCallLimitMiddleware throws (exitBehavior "error") once a run reaches
 * its model-call limit; the analyzer turns that into a 502.
 */
export function createCareerAgent({ model, searchTool }) {
  return createAgent({
    model,
    tools: [searchTool],
    systemPrompt: SYSTEM_PROMPT,
    middleware: [
      traceMiddleware(),
      searchBudgetMiddleware(),
      modelCallLimitMiddleware({ runLimit: LIMITS.MODEL_CALLS_PER_RUN, exitBehavior: "error" }),
    ],
  });
}

/**
 * Wraps the agent in the function the analyzer calls. Returns the full message
 * list of the run; the analyzer reads evidence and the final answer from it and
 * never sends it to the client.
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
