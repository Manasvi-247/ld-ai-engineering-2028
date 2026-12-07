import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { TOOL_NAME } from "../tools/universityInfoTool.js";
import { extractText } from "../utils/extractText.js";

function isUniversityToolMessage(message) {
  return ToolMessage.isInstance(message) && message.name === TOOL_NAME;
}

/**
 * Summarises the tool use in one run's messages:
 * - `calls`: every tool message for the university tool, including rejected
 *   (invalid arguments) and budget-blocked calls
 * - `lookups`: calls that actually returned a record or a not-found result,
 *   i.e. real evidence the answer can rest on
 */
export function summariseToolUse(messages) {
  const toolMessages = (messages ?? []).filter(isUniversityToolMessage);
  return {
    calls: toolMessages.length,
    lookups: toolMessages.filter((message) => message.status !== "error").length,
  };
}

/**
 * Text of the agent's final answer: the last message, when it is an AI message
 * without pending tool calls. Tool messages and tool-call requests are never
 * returned, so intermediate steps cannot leak to the client.
 */
export function finalAnswerText(messages) {
  const last = messages?.at(-1);
  if (!AIMessage.isInstance(last) || last.tool_calls?.length) {
    return "";
  }
  return extractText(last);
}
