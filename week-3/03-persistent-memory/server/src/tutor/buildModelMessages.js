import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { SUMMARY_HEADING } from "../prompts/summaryPrompt.js";

const TO_LANGCHAIN = Object.freeze({
  user: (content) => new HumanMessage(content),
  assistant: (content) => new AIMessage(content),
});

/**
 * Model input, in this exact order: the tutor system prompt (byte-identical on
 * every call), the rolling summary of older turns when there is one, the
 * conversation's recent turns in chronological order, then the current prompt
 * exactly once. The current prompt is never in `history` yet: it is stored only
 * after the model replies, so it cannot appear twice.
 *
 * The summary is a second system message: @langchain/google collects every
 * system message, in order, into Gemini's systemInstruction, so the tutor
 * prompt stays the first (cacheable) part and the summary follows it.
 */
export function buildModelMessages({ systemPrompt, summary = "", history, prompt }) {
  return [
    new SystemMessage(systemPrompt),
    ...(summary ? [new SystemMessage(`${SUMMARY_HEADING}\n${summary}`)] : []),
    ...history.map(({ role, content }) => TO_LANGCHAIN[role](content)),
    new HumanMessage(prompt),
  ];
}
