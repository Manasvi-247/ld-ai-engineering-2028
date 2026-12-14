import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HISTORY_WINDOW_MESSAGES,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEFAULT_MODEL_TIMEOUT_MS,
  DEFAULT_PORT,
  DEFAULT_SUMMARY_ENABLED,
  DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS,
  DEFAULT_SUMMARY_MIN_BATCH,
  loadConfig,
} from "../src/config.js";
import { CONNECT_OPTIONS, databaseName } from "../src/db.js";
import { createFailingModel } from "../src/failingModel.js";
import { messageText } from "../src/llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { assertStorableMessage, assertSummaryUpdate, makeTitle } from "../src/memory/messages.js";
import { buildModelMessages } from "../src/tutor/buildModelMessages.js";
import { isValidConversationId, parseChatBody } from "../src/routes/validation.js";

const SECRET_URI = "mongodb+srv://student:hunter2@cluster0.example.net/ld-w3-03-persistent-memory?retryWrites=true";
const FULL = { GEMINI_API_KEY: "secret-key-value", GEMINI_MODEL: "some-model", MONGO_URI: SECRET_URI };

describe("loadConfig", () => {
  test("reads the values and applies the defaults", () => {
    assert.deepEqual(loadConfig(FULL), {
      geminiApiKey: "secret-key-value",
      geminiModel: "some-model",
      port: DEFAULT_PORT,
      mongoUri: SECRET_URI,
      modelTimeoutMs: DEFAULT_MODEL_TIMEOUT_MS,
      historyWindowMessages: DEFAULT_HISTORY_WINDOW_MESSAGES,
      maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
      summaryEnabled: DEFAULT_SUMMARY_ENABLED,
      summaryMinBatch: DEFAULT_SUMMARY_MIN_BATCH,
      summaryMaxOutputTokens: DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS,
    });
    assert.equal(DEFAULT_PORT, 8303);
    assert.equal(DEFAULT_SUMMARY_ENABLED, true);
    assert.equal(DEFAULT_SUMMARY_MIN_BATCH, 4);
    assert.equal(DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS, 200);
    assert.equal(DEFAULT_HISTORY_WINDOW_MESSAGES, 12);
    assert.equal(DEFAULT_MAX_OUTPUT_TOKENS, 800);
  });

  test("MONGO_URI is required and must be a MongoDB connection string; its value is never echoed", () => {
    assert.throws(() => loadConfig({ ...FULL, MONGO_URI: undefined }), /Missing required environment variable MONGO_URI/);
    assert.equal(loadConfig({ ...FULL, MONGO_URI: "mongodb://127.0.0.1:27017/x" }).mongoUri, "mongodb://127.0.0.1:27017/x");
    const bad = "postgres://student:hunter2@host/db";
    assert.throws(() => loadConfig({ ...FULL, MONGO_URI: bad }), (error) => {
      assert.match(error.message, /MONGO_URI must start with mongodb:\/\/ or mongodb\+srv:\/\//);
      assert.doesNotMatch(error.message, /hunter2/);
      return true;
    });
  });

  test("the old MEMORY_MODE setting is gone: MongoDB is the only store", () => {
    assert.equal("memoryMode" in loadConfig({ ...FULL, MEMORY_MODE: "array" }), false);
  });

  test("fails fast on a missing variable or a bad value, without printing any value", () => {
    assert.throws(() => loadConfig({}), /Missing required environment variable GEMINI_API_KEY/);
    assert.throws(() => loadConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "  " }), /GEMINI_MODEL/);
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

describe("MongoDB helpers", () => {
  test("connect options fail fast: 5 s server selection and no command buffering", () => {
    assert.deepEqual({ ...CONNECT_OPTIONS }, { serverSelectionTimeoutMS: 5000, bufferCommands: false });
  });

  test("databaseName reads only the database from a connection string (for logs)", () => {
    assert.equal(databaseName(SECRET_URI), "ld-w3-03-persistent-memory");
    assert.equal(databaseName("mongodb://127.0.0.1:27999/ld-w3-03-db-down"), "ld-w3-03-db-down");
    assert.equal(databaseName("mongodb://localhost:27017"), "test");
    assert.doesNotMatch(databaseName(SECRET_URI), /hunter2|student|cluster0/);
  });
});

describe("stored message rules", () => {
  test("makeTitle: one line, whitespace collapsed, at most 100 characters", () => {
    assert.equal(makeTitle("  Explain\n\n closures\twith   an example  "), "Explain closures with an example");
    assert.equal(makeTitle("x".repeat(250)).length, 100);
    assert.equal(makeTitle("short"), "short");
  });

  test("makeTitle never splits a character made of two code units", () => {
    const title = makeTitle(`${"a".repeat(99)}😀😀`);
    assert.equal(Array.from(title).length, 100);
    assert.ok(title.endsWith("😀"));
  });

  test("only user and assistant messages with non-empty text can be stored", () => {
    assert.doesNotThrow(() => assertStorableMessage({ role: "user", content: "hi" }));
    assert.throws(() => assertStorableMessage({ role: "system", content: "x" }), /role must be one of user, assistant/);
    assert.throws(() => assertStorableMessage({ role: "assistant", content: "  " }), /non-empty string/);
    assert.throws(() => assertStorableMessage(null), /role/);
  });

  test("summary updates must be non-empty and cover whole pairs", () => {
    assert.doesNotThrow(() => assertSummaryUpdate({ summary: "S", summarizedCount: 2 }));
    assert.throws(() => assertSummaryUpdate({ summary: " ", summarizedCount: 2 }), /summary must be a non-empty string/);
    for (const summarizedCount of [0, 3, -2, 1.5, "2"]) {
      assert.throws(() => assertSummaryUpdate({ summary: "S", summarizedCount }), /positive even integer/, String(summarizedCount));
    }
  });
});
