import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { createLogger } from "../src/utils/logger.js";

let toolCallCounter = 0;

/** AI message requesting the given tool calls, each `[name, args]`. */
export function toolRequest(...calls) {
  return new AIMessage({
    content: "",
    tool_calls: calls.map(([name, args = {}]) => ({ id: `call_${(toolCallCounter += 1)}`, name, args })),
  });
}

/** Tool message carrying `output` as JSON, as the real tools return it. */
export function toolResult(name, output, options = {}) {
  return new ToolMessage({
    tool_call_id: options.toolCallId ?? `call_${(toolCallCounter += 1)}`,
    name,
    content: typeof output === "string" ? output : JSON.stringify(output),
    ...(options.status && { status: options.status }),
  });
}

export const TOTAL_OUTPUT = Object.freeze({ currency: "INR", totalSpent: 13500, totalSpentText: "INR 13,500", expenseCount: 10 });

export const BUDGET_OUTPUT = Object.freeze({
  currency: "INR",
  monthlyBudget: 20000,
  monthlyBudgetText: "INR 20,000",
  totalSpent: 13500,
  totalSpentText: "INR 13,500",
  remaining: 6500,
  remainingText: "INR 6,500",
  withinBudget: true,
});

/** Messages of a typical successful run: one tool call, then the final answer. */
export function groundedRun(answer = "You have spent INR 13,500 so far this month.", { name = TOOL_NAMES.TOTAL, output = TOTAL_OUTPUT } = {}) {
  const request = toolRequest([name, {}]);
  return [
    new HumanMessage("question"),
    request,
    toolResult(name, output, { toolCallId: request.tool_calls[0].id }),
    new AIMessage(answer),
  ];
}

/** Messages of a run where the model answered without calling any tool. */
export function unverifiedRun(answer = "You have probably spent about INR 10,000.") {
  return [new HumanMessage("question"), new AIMessage(answer)];
}

/** Logger that records lines instead of printing them. */
export function captureLogger() {
  const lines = [];
  const logger = createLogger({ info: (line) => lines.push(line), error: (line) => lines.push(line) });
  return { logger, lines };
}
