import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { createMemory } from "../src/memory/index.js";
import { buildClient, chat, fakeModel, roles, shape } from "./helpers.js";

const JS = "My preferred language is JavaScript.";
const PY = "My preferred language is Python.";
const ASK = "Which language do I prefer?";

describe("POST /api/tutor/chat · success", () => {
  test("200 returns the same conversationId and the reply text, nothing else", async () => {
    const { http } = buildClient({ model: fakeModel("Closures keep access to outer variables.") });
    const res = await chat(http, "chat-1", "I am a beginner learning closures. Explain with a small example.");

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { conversationId: "chat-1", response: "Closures keep access to outer variables." });
  });

  test("the prompt is trimmed before it is sent and stored", async () => {
    const { http, model, memory } = buildClient();
    await chat(http, "chat-1", "   What is a loop?  \n");
    assert.equal(model.calls[0].messages.at(-1).content, "What is a loop?");
    assert.equal(memory.get("chat-1")[0].content, "What is a loop?");
  });

  test("UUID conversation ids are accepted", async () => {
    const { http } = buildClient();
    const id = "3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c";
    const res = await chat(http, id, "hi");
    assert.equal(res.status, 200);
    assert.equal(res.body.conversationId, id);
  });

  test("Markdown and fenced code in the reply are returned unchanged", async () => {
    const reply = "Here you go:\n\n```javascript\nconst add = (a, b) => a + b;\n```";
    const { http } = buildClient({ model: fakeModel(reply) });
    assert.equal((await chat(http, "c", "Show me an arrow function")).body.response, reply);
  });

  test("content-part replies are joined into one string", async () => {
    const model = fakeModel();
    model.invoke = async () => ({ content: [{ type: "text", text: "Part one. " }, { type: "text", text: "Part two." }] });
    const { http } = buildClient({ model });
    assert.equal((await chat(http, "c", "hi")).body.response, "Part one. Part two.");
  });

  test("the model call gets an abort signal (per-call timeout)", async () => {
    const { http, model } = buildClient();
    await chat(http, "c", "hi");
    assert.ok(model.calls[0].options.signal instanceof AbortSignal);
  });
});

describe("message order sent to the model, per stage", () => {
  test("stateless: system + current prompt only, on every turn", async () => {
    const { http, model } = buildClient({ mode: "stateless" });
    await chat(http, "chat-a", JS);
    await chat(http, "chat-a", ASK);

    assert.deepEqual(roles(model.calls[0].messages), ["system", "human"]);
    assert.deepEqual(shape(model.calls[1].messages), [
      ["system", TUTOR_SYSTEM_PROMPT],
      ["human", ASK],
    ]);
  });

  test("array: system + EVERY conversation's earlier turns + current prompt", async () => {
    const memory = createMemory("array");
    memory.clear("reset");
    const { http, model } = buildClient({ memory });
    await chat(http, "chat-a", JS);
    await chat(http, "chat-b", ASK);

    assert.deepEqual(shape(model.calls[1].messages), [
      ["system", TUTOR_SYSTEM_PROMPT],
      ["human", JS],
      ["ai", `Reply 1 to: ${JS}`],
      ["human", ASK],
    ]);
    memory.clear("reset");
  });

  test("map: system + this conversation's turns in order + current prompt exactly once", async () => {
    const { http, model } = buildClient();
    await chat(http, "chat-a", JS);
    await chat(http, "chat-b", PY);
    await chat(http, "chat-a", "Show me a for loop.");
    await chat(http, "chat-a", ASK);

    assert.deepEqual(shape(model.calls[3].messages), [
      ["system", TUTOR_SYSTEM_PROMPT],
      ["human", JS],
      ["ai", `Reply 1 to: ${JS}`],
      ["human", "Show me a for loop."],
      ["ai", "Reply 3 to: Show me a for loop."],
      ["human", ASK],
    ]);
    const currentCount = model.calls[3].messages.filter((m) => m.content === ASK).length;
    assert.equal(currentCount, 1, "current prompt appears exactly once");
  });

  test("map: chat B never sees chat A (acceptance: recalls Python, not A's information)", async () => {
    const { http, model } = buildClient();
    await chat(http, "chat-a", JS);
    await chat(http, "chat-b", PY);
    await chat(http, "chat-b", ASK);

    const [system, ...conversation] = model.calls[2].messages;
    assert.equal(system.content, TUTOR_SYSTEM_PROMPT);
    const sentForB = JSON.stringify(shape(conversation));
    assert.match(sentForB, /Python/);
    assert.doesNotMatch(sentForB, /JavaScript/);
  });

  test("map: 'simplify the previous example' carries the previous assistant reply", async () => {
    const example = "```javascript\nfunction counter() { let n = 0; return () => ++n; }\n```";
    const { http, model } = buildClient({ model: fakeModel((messages) => (messages.length === 2 ? example : "Simpler.")) });
    await chat(http, "chat-a", "Explain closures with an example.");
    await chat(http, "chat-a", "Simplify the previous example.");

    const second = model.calls[1].messages;
    assert.deepEqual(roles(second), ["system", "human", "ai", "human"]);
    assert.equal(second[2].content, example);
  });

  test("the system prompt is sent on every call but never stored", async () => {
    const { http, memory } = buildClient();
    await chat(http, "chat-a", JS);
    assert.deepEqual(memory.get("chat-a").map((m) => m.role), ["user", "assistant"]);
  });
});

describe("POST /api/tutor/chat · 400 before any model call", () => {
  const cases = [
    ["missing conversationId", { prompt: "hi" }, "conversationId is required."],
    ["null conversationId", { conversationId: null, prompt: "hi" }, "conversationId is required."],
    ["numeric conversationId", { conversationId: 42, prompt: "hi" }, "conversationId must be a string."],
    ["empty conversationId", { conversationId: "", prompt: "hi" }, /1–100 characters/],
    ["conversationId with a space", { conversationId: "chat 1", prompt: "hi" }, /letters, digits, hyphens or underscores/],
    ["conversationId with a slash", { conversationId: "../etc", prompt: "hi" }, /letters, digits/],
    ["conversationId over 100 chars", { conversationId: "a".repeat(101), prompt: "hi" }, /1–100/],
    ["missing prompt", { conversationId: "chat-1" }, "prompt is required."],
    ["non-string prompt", { conversationId: "chat-1", prompt: ["hi"] }, "prompt must be a string."],
    ["empty prompt", { conversationId: "chat-1", prompt: "" }, "prompt must not be empty or whitespace only."],
    ["whitespace-only prompt", { conversationId: "chat-1", prompt: " \n\t " }, "prompt must not be empty or whitespace only."],
    ["prompt over 4000 chars", { conversationId: "chat-1", prompt: "x".repeat(4001) }, "prompt must be at most 4,000 characters."],
    ["array body", [{ conversationId: "chat-1", prompt: "hi" }], /JSON object/],
  ];

  for (const [name, body, expected] of cases) {
    test(name, async () => {
      const { http, model, memory, logger } = buildClient();
      const res = await http.post("/api/tutor/chat").send(body);

      assert.equal(res.status, 400);
      assert.deepEqual(Object.keys(res.body), ["error"]);
      if (expected instanceof RegExp) assert.match(res.body.error, expected);
      else assert.equal(res.body.error, expected);
      assert.equal(model.calls.length, 0, "no model call");
      assert.equal(memory.size, 0, "nothing stored");
      assert.match(logger.lines.at(-1), /→ 400 .*\(no model call\)/);
    });
  }

  test("exactly 100 id characters and 4000 prompt characters are accepted", async () => {
    const { http } = buildClient();
    assert.equal((await chat(http, "a".repeat(100), "x".repeat(4000))).status, 200);
  });

  test("malformed JSON", async () => {
    const { http, model } = buildClient();
    const res = await http.post("/api/tutor/chat").set("Content-Type", "application/json").send('{"conversationId":');
    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { error: "Request body must be valid JSON." });
    assert.equal(model.calls.length, 0);
  });

  test("non-JSON body", async () => {
    const { http, model } = buildClient();
    const res = await http.post("/api/tutor/chat").set("Content-Type", "text/plain").send("hello");
    assert.equal(res.status, 400);
    assert.match(res.body.error, /JSON object/);
    assert.equal(model.calls.length, 0);
  });

  test("oversized body is a 400 too, without echoing the body", async () => {
    const { http, model } = buildClient();
    const res = await chat(http, "chat-1", "x".repeat(40_000));
    assert.equal(res.status, 400);
    assert.match(res.body.error, /too large/);
    assert.equal(model.calls.length, 0);
  });
});

describe("POST /api/tutor/chat · 502 leaves history unchanged", () => {
  const FAILURES = [
    ["provider error", () => fakeModel(new Error("upstream exploded: key=secret-123"))],
    ["empty reply", () => fakeModel("")],
    ["whitespace-only reply", () => fakeModel("  \n ")],
    ["timeout", () => fakeModel(Object.assign(new Error("aborted"), { name: "TimeoutError" }))],
  ];

  for (const [name, makeModel] of FAILURES) {
    test(`${name} → 502 with the generic message; earlier turns kept, current prompt not stored`, async () => {
      const memory = createMemory("map");
      const ok = buildClient({ memory });
      await chat(ok.http, "chat-a", JS);
      const before = memory.get("chat-a");

      const failing = buildClient({ memory, model: makeModel() });
      const res = await chat(failing.http, "chat-a", ASK);

      assert.equal(res.status, 502);
      assert.deepEqual(res.body, { error: "The tutor couldn't reply. Nothing was saved." });
      assert.doesNotMatch(JSON.stringify(res.body), /secret|exploded|stack/);
      assert.deepEqual(memory.get("chat-a"), before);
      assert.match(failing.logger.lines.at(-1), /→ 502 .* · history unchanged \(2 messages\)/);
    });
  }

  test("a failed first turn creates no entry for the id", async () => {
    const { http, memory } = buildClient({ model: fakeModel(new Error("down")) });
    assert.equal((await chat(http, "chat-new", "hi")).status, 502);
    assert.equal(memory.has("chat-new"), false);
  });

  test("after a failure the next successful turn sends the prompt once and stores one pair", async () => {
    const memory = createMemory("map");
    await chat(buildClient({ memory, model: fakeModel(new Error("down")) }).http, "chat-a", ASK);
    const ok = buildClient({ memory });
    await chat(ok.http, "chat-a", ASK);

    assert.deepEqual(roles(ok.model.calls[0].messages), ["system", "human"]);
    assert.equal(memory.count("chat-a"), 2);
  });

  test("array mode: a failure leaves the shared array unchanged too", async () => {
    const memory = createMemory("array");
    memory.clear("reset");
    await chat(buildClient({ memory }).http, "chat-a", JS);
    const failing = buildClient({ memory, model: fakeModel(new Error("down")) });
    await chat(failing.http, "chat-b", ASK);

    assert.equal(memory.count("any"), 2);
    assert.match(failing.logger.lines.at(-1), /shared history unchanged \(2 messages\)/);
    memory.clear("reset");
  });
});

describe("restart", () => {
  test("a new app with a new Map starts with every history empty", async () => {
    const before = buildClient();
    await chat(before.http, "chat-a", JS);
    await chat(before.http, "chat-b", PY);

    const afterRestart = buildClient();
    await chat(afterRestart.http, "chat-a", ASK);
    await chat(afterRestart.http, "chat-b", ASK);

    for (const call of afterRestart.model.calls) {
      assert.deepEqual(roles(call.messages), ["system", "human"]);
    }
    assert.equal(afterRestart.memory.count("chat-a"), 2);
  });
});

describe("other routes", () => {
  test("health reports the memory mode and the history window", async () => {
    for (const mode of ["stateless", "array", "map"]) {
      const { http } = buildClient({ mode });
      assert.deepEqual((await http.get("/api/tutor/health")).body, {
        status: "ok",
        memoryMode: mode,
        historyWindowMessages: 12,
        summaryEnabled: false,
        summaryMinBatch: 4,
      });
    }
    const { http } = buildClient({ historyWindow: 6 });
    assert.equal((await http.get("/api/tutor/health")).body.historyWindowMessages, 6);
  });

  test("unknown routes are a JSON 404", async () => {
    const { http } = buildClient();
    const res = await http.get("/api/nope");
    assert.equal(res.status, 404);
    assert.match(res.body.error, /not found/);
  });
});
