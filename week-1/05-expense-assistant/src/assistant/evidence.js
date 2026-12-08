import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { ALL_TOOL_NAMES } from "../tools/toolNames.js";
import { extractText } from "../utils/extractText.js";

function isExpenseToolMessage(message) {
  return ToolMessage.isInstance(message) && ALL_TOOL_NAMES.includes(message.name);
}

/** The parsed JSON output of a successful tool call, or null. */
function parseSuccess(message) {
  if (message.status === "error" || typeof message.content !== "string") {
    return null;
  }
  try {
    const output = JSON.parse(message.content);
    return output && typeof output === "object" && !("error" in output) ? output : null;
  } catch {
    return null;
  }
}

/**
 * Summarises the tool use in one run's messages:
 * - `calls`: every tool message for an expense tool, including calls that
 *   were rejected (invalid arguments), blocked by the budget or returned an
 *   `{ error }` result
 * - `results`: the successful ones as `{ name, output }`, i.e. the real
 *   evidence an answer can rest on. A not-found category counts: it is a
 *   real answer from the records.
 */
export function collectEvidence(messages) {
  const toolMessages = (messages ?? []).filter(isExpenseToolMessage);
  const results = toolMessages
    .map((message) => ({ name: message.name, output: parseSuccess(message) }))
    .filter(({ output }) => output !== null);
  return { calls: toolMessages.length, results };
}

/** Evidence of several runs in the same request. */
export function mergeEvidence(a, b) {
  return { calls: a.calls + b.calls, results: [...a.results, ...b.results] };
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
