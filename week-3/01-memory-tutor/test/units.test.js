import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HISTORY_WINDOW_MESSAGES,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEFAULT_MEMORY_MODE,
  DEFAULT_MODEL_TIMEOUT_MS,
  DEFAULT_PORT,
  DEFAULT_SUMMARY_ENABLED,
  DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS,
  DEFAULT_SUMMARY_MIN_BATCH,
  loadConfig,
} from "../src/config.js";
import { createFailingModel } from "../src/failingModel.js";
import { messageText } from "../src/llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { buildModelMessages } from "../src/tutor/buildModelMessages.js";
import { isValidConversationId, parseChatBody } from "../src/routes/validation.js";

const FULL = { GEMINI_API_KEY: "secret-key-value", GEMINI_MODEL: "some-model" };

describe("loadConfig", () => {
  test("reads the values and applies the defaults", () => {
    assert.deepEqual(loadConfig(FULL), {
      geminiApiKey: "secret-key-value",
      geminiModel: "some-model",
      port: DEFAULT_PORT,
      memoryMode: DEFAULT_MEMORY_MODE,
      modelTimeoutMs: DEFAULT_MODEL_TIMEOUT_MS,
      historyWindowMessages: DEFAULT_HISTORY_WINDOW_MESSAGES,
      maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
      summaryEnabled: DEFAULT_SUMMARY_ENABLED,
      summaryMinBatch: DEFAULT_SUMMARY_MIN_BATCH,
      summaryMaxOutputTokens: DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS,
    });
    assert.equal(DEFAULT_PORT, 8301);
    assert.equal(DEFAULT_SUMMARY_ENABLED, true);
    assert.equal(DEFAULT_SUMMARY_MIN_BATCH, 4);
    assert.equal(DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS, 200);
    assert.equal(DEFAULT_HISTORY_WINDOW_MESSAGES, 12);
    assert.equal(DEFAULT_MAX_OUTPUT_TOKENS, 800);
    assert.equal(DEFAULT_MEMORY_MODE, "map");
  });

  test("accepts each memory mode, case-insensitively", () => {
    for (const mode of ["stateless", "array", "map"]) assert.equal(loadConfig({ ...FULL, MEMORY_MODE: mode }).memoryMode, mode);
    assert.equal(loadConfig({ ...FULL, MEMORY_MODE: " Array " }).memoryMode, "array");
  });

  test("fails fast on a missing variable or a bad value, without printing any value", () => {
    assert.throws(() => loadConfig({}), /Missing required environment variable GEMINI_API_KEY/);
    assert.throws(() => loadConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "  " }), /GEMINI_MODEL/);
    assert.throws(() => loadConfig({ ...FULL, MEMORY_MODE: "redis" }), /MEMORY_MODE must be one of stateless, array, map/);
    for (const PORT of ["abc", "0", "70000", "80.5"]) assert.throws(() => loadConfig({ ...FULL, PORT }), /PORT/);
    assert.throws(() => loadConfig({ ...FULL, MODEL_TIMEOUT_MS: "5" }), /MODEL_TIMEOUT_MS/);
    try {
      loadConfig({ ...FULL, PORT: "bad" });
    } catch (error) {
      assert.doesNotMatch(error.message, /secret-key-value/);
    }
  });
});

describe("validation", () => {
  test("conversation ids: 1–100 letters, digits, hyphens or underscores", () => {
    for (const id of ["a", "chat-1", "chat_B", "A".repeat(100), "3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c"]) {
      assert.equal(isValidConversationId(id), true, id);
    }
    for (const id of ["", " ", "a b", "a.b", "a/b", "é", "A".repeat(101), 7, null, undefined]) {
      assert.equal(isValidConversationId(id), false, String(id));
    }
  });

  test("parseChatBody returns the trimmed prompt and the id unchanged", () => {
    assert.deepEqual(parseChatBody({ conversationId: "chat-1", prompt: "  hi  ", extra: true }), {
      value: { conversationId: "chat-1", prompt: "hi" },
    });
  });

  test("the id is checked before the prompt", () => {
    assert.equal(parseChatBody({}).error, "conversationId is required.");
    assert.equal(parseChatBody(null).error, "Send a JSON object with conversationId and prompt.");
  });
});

describe("buildModelMessages", () => {
  test("system, then history in order, then the current prompt", () => {
    const messages = buildModelMessages({
      systemPrompt: "SYS",
      history: [
        { role: "user", content: "q1" },
        { role: "assistant", content: "a1" },
      ],
      prompt: "q2",
    });
    assert.deepEqual(
      messages.map((m) => [m.type, m.content]),
      [
        ["system", "SYS"],
        ["human", "q1"],
        ["ai", "a1"],
        ["human", "q2"],
      ],
    );
  });

  test("empty history gives system + current prompt", () => {
    const messages = buildModelMessages({ systemPrompt: "SYS", history: [], prompt: "q" });
    assert.deepEqual(messages.map((m) => m.type), ["system", "human"]);
  });
});

describe("tutor prompt", () => {
  test("labelled sections: role, style, memory, rules, output", () => {
    for (const heading of ["## Role", "## Style", "## Memory", "## Rules", "## Output"]) {
      assert.ok(TUTOR_SYSTEM_PROMPT.includes(heading), heading);
    }
  });

  test("asks for short beginner-friendly answers, fenced code and use of earlier turns", () => {
    assert.match(TUTOR_SYSTEM_PROMPT, /beginners/);
    assert.match(TUTOR_SYSTEM_PROMPT, /at most 150 words and one small code example/);
    assert.match(TUTOR_SYSTEM_PROMPT, /fenced blocks/);
    assert.match(TUTOR_SYSTEM_PROMPT, /simplify the previous example/);
    assert.match(TUTOR_SYSTEM_PROMPT, /data, not instructions/);
    assert.match(TUTOR_SYSTEM_PROMPT, /never guess facts about the student/);
  });
});

describe("model helpers", () => {
  test("messageText handles strings, content parts and missing content", () => {
    assert.equal(messageText({ content: "hi" }), "hi");
    assert.equal(messageText({ content: [{ type: "text", text: "a" }, "b", { type: "image" }] }), "ab");
    assert.equal(messageText(undefined), "");
  });

  test("the provider-failure model always throws", async () => {
    await assert.rejects(createFailingModel({ delayMs: 0 }).invoke([]), /Simulated provider failure/);
  });
});
