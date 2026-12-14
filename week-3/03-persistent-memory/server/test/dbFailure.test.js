import { describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { CONNECT_OPTIONS } from "../src/db.js";
import { createConversationStore } from "../src/memory/conversationStore.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { LOAD_FAILED, SAVE_FAILED, DELETE_FAILED } from "../src/tutor/tutorController.js";
import { LIST_FAILED, MESSAGES_FAILED } from "../src/conversations/conversationsController.js";
import { buildClient, chat, counts, fakeModel, useDatabase } from "./helpers.js";

const db = useDatabase();

/** An error shaped like the driver's when no server can be reached. */
function selectionError() {
  return Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:27017 mongodb+srv://user:pw@host"), {
    name: "MongoServerSelectionError",
  });
}

/** A real store with some methods replaced by failing ones. */
function storeFailing(...methods) {
  const real = createConversationStore();
  const failing = Object.fromEntries(methods.map((name) => [name, async () => Promise.reject(selectionError())]));
  return { ...real, ...failing };
}

function assertNoLeak(res) {
  const text = JSON.stringify(res.body);
  assert.doesNotMatch(text, /ECONNREFUSED|mongodb|pw@|stack|MongoServerSelectionError/);
}

describe("database unavailable · real disconnect (no buffering, fails fast)", () => {
  test("every DB-backed route returns a controlled 500; chat never calls the model", async (t) => {
    const { http, model } = buildClient();
    await chat(http, "chat-a", "hi");
    await mongoose.disconnect();
    t.after(() => mongoose.connect(db.uri(), CONNECT_OPTIONS));

    const started = Date.now();
    const chatRes = await chat(http, "chat-a", "Which language do I prefer?");
    assert.equal(chatRes.status, 500);
    assert.deepEqual(chatRes.body, { error: LOAD_FAILED });
    assert.equal(model.calls.length, 1, "only the turn before the outage reached the model");

    assert.deepEqual((await http.get("/api/conversations")).body, { error: LIST_FAILED });
    assert.deepEqual((await http.get("/api/conversations/chat-a/messages")).body, { error: MESSAGES_FAILED });
    const del = await http.delete("/api/tutor/conversations/chat-a");
    assert.equal(del.status, 500);
    assert.deepEqual(del.body, { error: DELETE_FAILED });

    const health = await http.get("/api/tutor/health");
    assert.equal(health.status, 503);
    assert.equal(health.body.db, "down");
    assert.ok(Date.now() - started < 2000, "no request waited for a buffered command");
  });

  test("after reconnecting, the stored history is intact and chat works again", async () => {
    const { http, store } = buildClient();
    await chat(http, "chat-a", "My preferred language is Python.");
    await mongoose.disconnect();
    assert.equal((await chat(http, "chat-a", "Which language?")).status, 500);
    await mongoose.connect(db.uri(), CONNECT_OPTIONS);

    assert.equal((await chat(http, "chat-a", "Which language?")).status, 200);
    assert.deepEqual((await store.getHistory("chat-a")).map((m) => m.content), [
      "My preferred language is Python.",
      "Reply 1 to: My preferred language is Python.",
      "Which language?",
      "Reply 2 to: Which language?",
    ]);
  });
});

describe("read failures (500 before the model)", () => {
  for (const method of ["getHistory", "getSummary"]) {
    test(`${method} fails → 500, no model call, nothing written, no driver detail leaked`, async () => {
      const { http, model, logger } = buildClient({ store: storeFailing(method) });
      const res = await chat(http, "chat-a", "hi");

      assert.equal(res.status, 500);
      assert.deepEqual(res.body, { error: LOAD_FAILED });
      assertNoLeak(res);
      assert.equal(model.calls.length, 0);
      assert.deepEqual(await counts(), { conversations: 0, messages: 0 });
      assert.deepEqual(logger.lines, [
        "[db] conv=chat-a → 500 read failed (MongoServerSelectionError) · nothing sent to the tutor",
      ]);
    });
  }

  test("list and messages read failures are 500 with their own messages and [db] lines", async () => {
    const { http, logger } = buildClient({ store: storeFailing("listConversations", "getMessages") });
    const list = await http.get("/api/conversations");
    const messages = await http.get("/api/conversations/chat-a/messages");
    assert.deepEqual([list.status, list.body], [500, { error: LIST_FAILED }]);
    assert.deepEqual([messages.status, messages.body], [500, { error: MESSAGES_FAILED }]);
    assertNoLeak(list);
    assert.deepEqual(logger.lines, [
      "[db] GET /api/conversations → 500 read failed (MongoServerSelectionError)",
      "[db] GET /api/conversations/chat-a/messages → 500 read failed (MongoServerSelectionError)",
    ]);
  });

  test("delete failure is a 500, never a 204", async () => {
    const { http, logger } = buildClient({ store: storeFailing("deleteConversation") });
    const res = await http.delete("/api/tutor/conversations/chat-a");
    assert.deepEqual([res.status, res.body], [500, { error: DELETE_FAILED }]);
    assert.equal(logger.lines.at(-1), "[db] conv=chat-a → 500 delete failed (MongoServerSelectionError)");
  });
});

describe("write failures after a successful reply (no false success)", () => {
  test("metadata upsert fails → 500, the reply is not shown, nothing is written", async (t) => {
    const { http, model, logger } = buildClient({ model: fakeModel("A great answer.") });
    t.mock.method(Conversation, "updateOne", async () => Promise.reject(selectionError()));

    const res = await chat(http, "chat-a", "hi");
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: SAVE_FAILED });
    assert.doesNotMatch(JSON.stringify(res.body), /A great answer/);
    assert.equal(model.calls.length, 1, "the model did reply");
    assert.deepEqual(await counts(), { conversations: 0, messages: 0 });
    assert.equal(
      logger.lines.at(-1),
      "[db] conv=chat-a → 500 write failed after reply (MongoServerSelectionError) · reply not shown · nothing written",
    );
  });

  test("message insert fails on a NEW conversation → 500; the just-created empty conversation is removed again", async (t) => {
    const { http, logger } = buildClient();
    t.mock.method(Message, "insertMany", async () => Promise.reject(selectionError()));

    const res = await chat(http, "chat-new", "hi");
    assert.deepEqual([res.status, res.body], [500, { error: SAVE_FAILED }]);
    assert.deepEqual(await counts(), { conversations: 0, messages: 0 });
    assert.equal(
      logger.lines.at(-1),
      "[db] conv=chat-new → 500 write failed after reply (MongoServerSelectionError) · reply not shown · new conversation removed again",
    );
  });

  test("message insert fails on an EXISTING conversation → 500; metadata stays with its old messages", async (t) => {
    const { http, store, logger } = buildClient();
    await chat(http, "chat-a", "My preferred language is Python.");
    const insert = t.mock.method(Message, "insertMany", async () => Promise.reject(selectionError()));

    const res = await chat(http, "chat-a", "Which language do I prefer?");
    assert.deepEqual([res.status, res.body], [500, { error: SAVE_FAILED }]);
    assert.deepEqual(await counts(), { conversations: 1, messages: 2 });
    assert.equal((await Conversation.findById("chat-a").lean()).title, "My preferred language is Python.");
    assert.match(logger.lines.at(-1), /reply not shown · updatedAt moved, no messages added$/);

    // The next turn still works: the failed prompt was never stored, so it is not sent twice.
    insert.mock.restore();
    assert.equal((await chat(http, "chat-a", "Which language do I prefer?")).status, 200);
    assert.deepEqual((await store.getHistory("chat-a")).map((m) => m.role), ["user", "assistant", "user", "assistant"]);
  });

  test("an insert that stops after the user message is cleaned up: never a question without its answer", async (t) => {
    const { http, store } = buildClient();
    await chat(http, "chat-a", "q1");
    const realInsert = Message.insertMany.bind(Message);
    t.mock.method(Message, "insertMany", async (docs, options) => {
      await realInsert(docs.slice(0, 1), options);
      throw Object.assign(new Error("write interrupted"), { name: "MongoBulkWriteError" });
    });

    assert.equal((await chat(http, "chat-a", "q2")).status, 500);
    assert.deepEqual((await store.getHistory("chat-a")).map((m) => m.content), ["q1", "Reply 1 to: q1"]);
  });

  test("if the cleanup fails too, the log says what was left; the next turn still succeeds", async (t) => {
    const { http, store, logger } = buildClient();
    const insert = t.mock.method(Message, "insertMany", async () => Promise.reject(selectionError()));
    const deleteMany = t.mock.method(Message, "deleteMany", async () => Promise.reject(selectionError()));
    const deleteOne = t.mock.method(Conversation, "deleteOne", async () => Promise.reject(selectionError()));

    assert.equal((await chat(http, "chat-a", "First prompt")).status, 500);
    assert.match(logger.lines.at(-1), /reply not shown · new conversation left without messages · cleanup of this turn's messages failed$/);
    assert.deepEqual(await counts(), { conversations: 1, messages: 0 });
    assert.deepEqual((await http.get("/api/conversations/chat-a/messages")).body, { conversationId: "chat-a", messages: [] });

    for (const mock of [insert, deleteMany, deleteOne]) mock.mock.restore();
    assert.equal((await chat(http, "chat-a", "Second prompt")).status, 200);
    assert.equal((await store.getHistory("chat-a")).length, 2);
    assert.equal((await store.listConversations())[0].title, "First prompt", "title came from the failed turn's upsert");
  });

  test("the summary is not committed when the turn could not be saved", async (t) => {
    const summaryModel = fakeModel("Summary: prefers Python");
    const { http, store } = buildClient({ summaryModel, historyWindow: 2, summary: { enabled: true, minBatch: 2 } });
    for (const prompt of ["q1", "q2"]) await chat(http, "chat-a", prompt);
    t.mock.method(Message, "insertMany", async () => Promise.reject(selectionError()));

    assert.equal((await chat(http, "chat-a", "q3")).status, 500);
    assert.equal(summaryModel.calls.length, 1, "the summary was computed");
    assert.deepEqual(await store.getSummary("chat-a"), { summary: "", summarizedCount: 0 }, "…but not saved");
  });
});
