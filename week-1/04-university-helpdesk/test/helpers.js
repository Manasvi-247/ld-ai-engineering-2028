import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { TOOL_NAME } from "../src/tools/universityInfoTool.js";
import { createLogger } from "../src/utils/logger.js";

let toolCallCounter = 0;

/** AI message asking for one lookup per topic. */
export function lookupRequest(...topics) {
  return new AIMessage({
    content: "",
    tool_calls: topics.map((topic) => ({ id: `call_${(toolCallCounter += 1)}`, name: TOOL_NAME, args: { topic } })),
  });
}

/** Tool message shaped like the university tool's output for a found record. */
export function lookupResult(topic, information, toolCallId = `call_${(toolCallCounter += 1)}`) {
  return new ToolMessage({
    tool_call_id: toolCallId,
    name: TOOL_NAME,
    content: JSON.stringify({ found: true, topic, information }),
  });
}

/** Messages of a typical successful run: one lookup, then the final answer. */
export function groundedRun(answer = "Yes. The library is open from 8 AM to 10 PM, so 9 PM is within opening hours.") {
  const request = lookupRequest("library");
  return [
    new HumanMessage("question"),
    request,
    lookupResult("library", "The library is open from 8 AM to 10 PM.", request.tool_calls[0].id),
    new AIMessage(answer),
  ];
}

/** Messages of a run where the model answered without calling the tool. */
export function unverifiedRun(answer = "Sure, the library closes at midnight.") {
  return [new HumanMessage("question"), new AIMessage(answer)];
}

/** Logger that records lines instead of printing them. */
export function captureLogger() {
  const lines = [];
  const logger = createLogger({ info: (line) => lines.push(line), error: (line) => lines.push(line) });
  return { logger, lines };
}
