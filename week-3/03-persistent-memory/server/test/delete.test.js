import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { buildClient, chat, counts, roles, useDatabase } from "./helpers.js";

useDatabase();

function remove(http, id) {
  return http.delete(`/api/tutor/conversations/${id}`);
}

describe("DELETE /api/tutor/conversations/:id", () => {
  test("204 with an empty body; the conversation and its messages are gone from MongoDB", async () => {
    const { http, model } = buildClient();
    await chat(http, "chat-a", "My preferred language is JavaScript.");
    await chat(http, "chat-a", "Which language do I prefer?");

    const res = await remove(http, "chat-a");
    assert.equal(res.status, 204);
    assert.equal(res.text, "");
    assert.equal(await Conversation.countDocuments({ _id: "chat-a" }), 0);
    assert.equal(await Message.countDocuments({ conversationId: "chat-a" }), 0);
    assert.equal((await http.get("/api/conversations/chat-a/messages")).status, 404);

    await chat(http, "chat-a", "Which language do I prefer?");
    assert.deepEqual(roles(model.calls.at(-1).messages), ["system", "human"], "reusing the id starts empty");
  });

  test("deleting A leaves B's documents and B's next model input unchanged", async () => {
    const { http, model, store, logger } = buildClient();
    await chat(http, "chat-a", "My preferred language is JavaScript.");
    await chat(http, "chat-b", "My preferred language is Python.");
    const bBefore = await store.getHistory("chat-b");

    await remove(http, "chat-a");
    assert.deepEqual(await store.getHistory("chat-b"), bBefore);
    assert.deepEqual(await counts(), { conversations: 1, messages: 2 });
    assert.equal(logger.lines.at(-1), "[db] conv=chat-a → 204 deleted conversation + 2 messages · other conversations untouched");

    await chat(http, "chat-b", "Which language do I prefer?");
    const sent = model.calls.at(-1).messages;
    assert.deepEqual(roles(sent), ["system", "human", "ai", "human"]);
    assert.equal(sent[1].content, "My preferred language is Python.");
  });

  test("unknown id is also 204 (idempotent) and creates nothing", async () => {
    const { http, logger } = buildClient();
    assert.equal((await remove(http, "never-used")).status, 204);
    assert.equal((await remove(http, "never-used")).status, 204);
    assert.deepEqual(await counts(), { conversations: 0, messages: 0 });
    assert.equal(logger.lines.at(-1), "[db] conv=never-used → 204 nothing stored for this id");
  });

  test("invalid id → 400 and nothing is deleted", async () => {
    const { http } = buildClient();
    await chat(http, "chat-a", "hi");
    for (const id of ["chat%20a", "a".repeat(101), "chat.a"]) {
      const res = await remove(http, id);
      assert.equal(res.status, 400, id);
      assert.match(res.body.error, /conversation id in the URL must be 1–100 characters/);
    }
    assert.deepEqual(await counts(), { conversations: 1, messages: 2 });
  });

  test("the deleted conversation disappears from the list", async () => {
    const { http } = buildClient();
    await chat(http, "chat-a", "first");
    await chat(http, "chat-b", "second");
    await remove(http, "chat-b");
    assert.deepEqual((await http.get("/api/conversations")).body.map((c) => c.id), ["chat-a"]);
  });
});
