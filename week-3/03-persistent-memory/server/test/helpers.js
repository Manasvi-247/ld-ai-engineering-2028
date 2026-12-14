import { after, before, beforeEach } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { AIMessage } from "@langchain/core/messages";
import { createApp } from "../src/app.js";
import { CONNECT_OPTIONS } from "../src/db.js";
import { createConversationStore } from "../src/memory/conversationStore.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";

const MODELS = [Conversation, Message];

/**
 * In-memory MongoDB for one test file, so the suite runs offline and never touches
 * Atlas. Every test starts from empty collections. Returns the server's URI getter,
 * for tests that disconnect and reconnect.
 */
export function useDatabase() {
  let server;
  before(async () => {
    server = await MongoMemoryServer.create();
    await mongoose.connect(server.getUri(), CONNECT_OPTIONS);
    await Promise.all(MODELS.map((Model) => Model.init()));
  });
  after(async () => {
    await mongoose.disconnect();
    await server.stop();
  });
  beforeEach(async () => {
    await Promise.all(MODELS.map((Model) => Model.deleteMany({})));
  });
  return { uri: () => server.getUri() };
}

export async function counts() {
  const [conversations, messages] = await Promise.all(MODELS.map((Model) => Model.countDocuments()));
  return { conversations, messages };
}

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

/**
 * A fresh app and store over the test database. Building a second client is what a
 * restart gives: new process state, the same MongoDB documents.
 */
export function buildClient({
  model = fakeModel(),
  summaryModel,
  store = createConversationStore(),
  historyWindow,
  summary,
  now,
  isDbUp,
} = {}) {
  const logger = captureLogger();
  const app = createApp({ model, summaryModel, store, logger, timeoutMs: 5000, historyWindow, summary, now, isDbUp });
  return { http: request(app), app, model, store, logger };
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
