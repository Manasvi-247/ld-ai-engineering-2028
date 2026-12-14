import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createConversationStore } from "../src/memory/conversationStore.js";
import { Conversation } from "../src/models/Conversation.js";
import { buildClient, chat, useDatabase } from "./helpers.js";

useDatabase();

const T0 = Date.parse("2026-12-01T10:00:00.000Z");

/** A store whose turns are one minute apart, so list order and updatedAt are predictable. */
function steppedStore() {
  let t = T0 - 60_000;
  return createConversationStore({ clock: () => new Date((t += 60_000)) });
}

describe("GET /api/conversations", () => {
  test("200 with an empty array when nothing is stored", async () => {
    const { http, model } = buildClient();
    const res = await http.get("/api/conversations");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
    assert.equal(model.calls.length, 0);
  });

  test("{ id, title, updatedAt } for each conversation, most recently updated first", async () => {
    const { http, model } = buildClient({ store: steppedStore() });
    await chat(http, "chat-a", "I'm a beginner. My preferred language is Python.");
    await chat(http, "chat-b", "Explain closures with a small example.");
    await chat(http, "chat-c", "What is a promise?");
    await chat(http, "chat-a", "How do I loop over a list?");
    const callsBefore = model.calls.length;

    const res = await http.get("/api/conversations");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, [
      { id: "chat-a", title: "I'm a beginner. My preferred language is Python.", updatedAt: "2026-12-01T10:03:00.001Z" },
      { id: "chat-c", title: "What is a promise?", updatedAt: "2026-12-01T10:02:00.001Z" },
      { id: "chat-b", title: "Explain closures with a small example.", updatedAt: "2026-12-01T10:01:00.001Z" },
    ]);
    assert.equal(model.calls.length, callsBefore, "no model call");
  });

  test("titles are the first prompt, kept after later turns, cut to 100 characters", async () => {
    const { http } = buildClient();
    const long = `Explain recursion ${"step by step ".repeat(20)}`;
    await chat(http, "chat-long", long);
    await chat(http, "chat-long", "Shorter follow-up");
    const [entry] = (await http.get("/api/conversations")).body;
    assert.equal(entry.title.length, 100);
    assert.ok(entry.title.startsWith("Explain recursion step by step"));
  });

  test("a failed turn is not listed", async () => {
    const { http } = buildClient({ model: { invoke: async () => Promise.reject(new Error("down")) } });
    await chat(http, "chat-fail", "hi");
    assert.deepEqual((await http.get("/api/conversations")).body, []);
  });

  test("never returns summaries or message text", async () => {
    const { http } = buildClient();
    await chat(http, "chat-a", "q1");
    await Conversation.updateOne({ _id: "chat-a" }, { $set: { summary: "private summary", summarizedCount: 2 } });
    const text = JSON.stringify((await http.get("/api/conversations")).body);
    assert.doesNotMatch(text, /private summary|summarizedCount|Reply 1/);
  });
});

describe("GET /api/conversations/:id/messages", () => {
  test("200 with the conversation id and its messages in chronological order", async () => {
    const { http, model } = buildClient();
    await chat(http, "chat-a", "My preferred language is Python.");
    await chat(http, "chat-b", "Other conversation");
    await chat(http, "chat-a", "Which language do I prefer?");
    const callsBefore = model.calls.length;

    const res = await http.get("/api/conversations/chat-a/messages");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      conversationId: "chat-a",
      messages: [
        { role: "user", content: "My preferred language is Python." },
        { role: "assistant", content: "Reply 1 to: My preferred language is Python." },
        { role: "user", content: "Which language do I prefer?" },
        { role: "assistant", content: "Reply 3 to: Which language do I prefer?" },
      ],
    });
    assert.equal(model.calls.length, callsBefore, "no model call");
  });

  test("only role and content per message: no ids, timestamps or conversationId", async () => {
    const { http } = buildClient();
    await chat(http, "chat-a", "hi");
    const { messages } = (await http.get("/api/conversations/chat-a/messages")).body;
    for (const message of messages) assert.deepEqual(Object.keys(message), ["role", "content"]);
  });

  test("404 for an unknown conversation", async () => {
    const { http } = buildClient();
    const res = await http.get("/api/conversations/never-used/messages");
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: "Conversation not found." });
  });

  test("ids are case-sensitive: a different case is unknown", async () => {
    const { http } = buildClient();
    await chat(http, "chat-a", "hi");
    assert.equal((await http.get("/api/conversations/CHAT-A/messages")).status, 404);
  });

  test("400 for an invalid id, before any database read", async () => {
    let reads = 0;
    const real = createConversationStore();
    const store = { ...real, getMessages: async (id) => ((reads += 1), real.getMessages(id)) };
    const { http } = buildClient({ store });
    for (const id of ["bad.id", "a".repeat(101), "chat%20a", "%24ne"]) {
      const res = await http.get(`/api/conversations/${id}/messages`);
      assert.equal(res.status, 400, id);
      assert.match(res.body.error, /conversation id in the URL must be 1–100 characters/);
    }
    assert.equal(reads, 0);
  });

  test("UUID ids work end to end", async () => {
    const { http } = buildClient();
    const id = "3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c";
    await chat(http, id, "hi");
    assert.equal((await http.get(`/api/conversations/${id}/messages`)).body.messages.length, 2);
  });
});
