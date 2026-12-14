import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { invokeModel } from "../llm.js";
import { buildSummaryRequest, SUMMARY_SYSTEM_PROMPT } from "../prompts/summaryPrompt.js";
import { normalizeText } from "./normalizeText.js";

// Bounds what a summary can add to every later request, even if the model ignores the word limit.
export const SUMMARY_MAX_CHARS = 1200;

/**
 * One short model call that folds the messages leaving the window into the
 * running summary. Never throws: a failure returns { ok: false } and the
 * caller falls back to sending those messages in full.
 */
export async function summarize(model, { previous, messages }, { timeoutMs }) {
  const input = [new SystemMessage(SUMMARY_SYSTEM_PROMPT), new HumanMessage(buildSummaryRequest(previous, messages))];
  try {
    const result = await invokeModel(model, input, { timeoutMs });
    const text = normalizeText(result.text).slice(0, SUMMARY_MAX_CHARS).trim();
    if (!text) return { ok: false, reason: "empty summary" };
    return { ok: true, text, usage: result.usage };
  } catch (error) {
    return { ok: false, reason: error?.name === "TimeoutError" ? "timed out" : `failed (${error?.name ?? "Error"})` };
  }
}

export function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}
