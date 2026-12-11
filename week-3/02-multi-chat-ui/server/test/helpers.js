import request from "supertest";
import { AIMessage } from "@langchain/core/messages";
import { createApp } from "../src/app.js";
import { createMemory } from "../src/memory/index.js";

/** Usage metadata in the shape @langchain/google puts on the AIMessage. */
export function fakeUsage({ input = 812, output = 156, cached = 0, total = input + output } = {}) {
  return {
    input_tokens: input,
    output_tokens: output,
    total_tokens: total,
    input_token_details: { cache_read: cached },
    output_token_details: { reasoning: 0 },
  };
}

/** Response metadata of a reply that stopped at maxOutputTokens, as @langchain/google reports it. */
export const TRUNCATED_METADATA = Object.freeze({
  model_provider: "google",
  finish_reason: "MAX_TOKENS",
  normalized_finish_reason: "length",
});

/**
 * Stands in for Gemini and records the exact messages of every call.
 * `reply` is a string, a function of the messages, or an Error to throw.
 * By default it answers "Reply <n> to: <current prompt>".
 * `usage` (a function of the messages, or an object) adds usage metadata; without it
 * the reply reports none. `truncated: true` marks the reply as cut off at the cap.
 */
export function fakeModel(reply, { usage, truncated = false } = {}) {
  const calls = [];
  return {
    calls,
    async invoke(messages, options) {
      calls.push({ messages, options });
      if (reply instanceof Error) throw reply;
      let content;
      if (typeof reply === "function") content = await reply(messages);
      else if (reply !== undefined) content = reply;
      else content = `Reply ${calls.length} to: ${messages.at(-1).content}`;
      return new AIMessage({
        content,
        ...(usage && { usage_metadata: typeof usage === "function" ? usage(messages) : usage }),
        response_metadata: truncated ? { ...TRUNCATED_METADATA } : { model_provider: "google", finish_reason: "STOP" },
      });
    },
  };
}

/** [type, content] pairs, e.g. ["system", …], ["human", …], ["ai", …]. */
export function shape(messages) {
  return messages.map((message) => [message.type, message.content]);
}

export function roles(messages) {
  return messages.map((message) => message.type);
}

export function captureLogger() {
  const lines = [];
  return {
    lines,
    info: (tag, message) => lines.push(`[${tag}] ${message}`),
    error: (tag, message) => lines.push(`[${tag}] ${message}`),
  };
}

/** A fresh app over the given memory stage (a new Map each time = a restarted server). */
export function buildClient({
  mode = "map",
  model = fakeModel(),
  summaryModel,
  memory = createMemory(mode),
  historyWindow,
  summary,
  now,
} = {}) {
  const logger = captureLogger();
  const app = createApp({ model, summaryModel, memory, logger, timeoutMs: 5000, historyWindow, summary, now });
  return { http: request(app), app, model, memory, logger };
}

export function chat(http, conversationId, prompt) {
  return http.post("/api/tutor/chat").send({ conversationId, prompt });
}

/** Clock that advances by `stepMs` each time it is read, for stable timings in log lines. */
export function steppingClock(stepMs = 1800) {
  let t = 0;
  return () => {
    const value = t;
    t += stepMs;
    return value;
  };
}
