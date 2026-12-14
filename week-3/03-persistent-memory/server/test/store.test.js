import { describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createConversationStore } from "../src/memory/conversationStore.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { counts, useDatabase } from "./helpers.js";

useDatabase();

const T0 = Date.parse("2026-12-01T10:00:00.000Z");

/** A clock that advances one minute per turn, so timestamps are predictable. */
function minuteClock(start = T0) {
  let t = start - 60_000;
  return () => new Date((t += 60_000));
}

const frozenClock = () => new Date(T0);

describe("appendTurn · first and later turns", () => {
  test("a first turn upserts one conversation and inserts two messages", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    const saved = await store.appendTurn("chat-a", "Explain closures.", "A closure keeps its scope.");

    assert.deepEqual(saved, { conversationCreated: true, messageCount: 2 });
    assert.deepEqual(await counts(), { conversations: 1, messages: 2 });
  });

  test("the Conversation document: string _id, title, summary fields, timestamps, no __v", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    await store.appendTurn("chat-a", "Explain closures.", "A closure keeps its scope.");

    const doc = await Conversation.findById("chat-a").lean();
    assert.deepEqual(Object.keys(doc).sort(), ["_id", "createdAt", "summarizedCount", "summary", "title", "updatedAt"]);
    assert.equal(doc._id, "chat-a");
    assert.equal(doc.title, "Explain closures.");
    assert.equal(doc.summary, "");
    assert.equal(doc.summarizedCount, 0);
    assert.equal(doc.createdAt.toISOString(), "2026-12-01T10:00:00.000Z");
    assert.equal(doc.updatedAt.toISOString(), "2026-12-01T10:00:00.001Z", "latest activity = the assistant message");
  });

  test("the Message documents: ObjectId, string conversationId, role, content, user 1 ms before assistant", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    await store.appendTurn("chat-a", "Explain closures.", "A closure keeps its scope.");

    const [user, assistant] = await Message.find({ conversationId: "chat-a" }).sort({ createdAt: 1, _id: 1 }).lean();
    assert.ok(user._id instanceof mongoose.Types.ObjectId);
    assert.equal(typeof user.conversationId, "string");
    assert.deepEqual([user.role, user.content], ["user", "Explain closures."]);
    assert.deepEqual([assistant.role, assistant.content], ["assistant", "A closure keeps its scope."]);
    assert.equal(assistant.createdAt - user.createdAt, 1);
    assert.equal("__v" in user, false);
  });

  test("a second turn keeps the metadata document and the title, and adds two messages", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    await store.appendTurn("chat-a", "Explain closures.", "A closure keeps its scope.");
    const saved = await store.appendTurn("chat-a", "Now simplify it, with a completely different prompt.", "Simpler.");

    assert.deepEqual(saved, { conversationCreated: false, messageCount: 4 });
    assert.deepEqual(await counts(), { conversations: 1, messages: 4 });
    assert.equal((await Conversation.findById("chat-a").lean()).title, "Explain closures.", "$setOnInsert: title never changes");
  });

  test("updatedAt moves on every successful turn; createdAt does not", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    await store.appendTurn("chat-a", "q1", "a1");
    const first = await Conversation.findById("chat-a").lean();
    await store.appendTurn("chat-a", "q2", "a2");
    const second = await Conversation.findById("chat-a").lean();

    assert.equal(second.createdAt.getTime(), first.createdAt.getTime());
    assert.equal(second.updatedAt - first.updatedAt, 60_000);
  });

  test("the title is the first prompt on one line, cut to 100 characters", async () => {
    const store = createConversationStore();
    await store.appendTurn("chat-a", `Explain\n\nclosures   ${"x".repeat(200)}`, "ok");
    const { title } = await Conversation.findById("chat-a").lean();
    assert.equal(title.length, 100);
    assert.ok(title.startsWith("Explain closures xxx"));
  });

  test("a frozen clock still gives every turn a later timestamp than the previous one", async () => {
    const store = createConversationStore({ clock: frozenClock });
    for (let i = 1; i <= 3; i += 1) await store.appendTurn("chat-a", `q${i}`, `a${i}`);
    const times = (await Message.find({ conversationId: "chat-a" }).sort({ _id: 1 }).lean()).map((m) => m.createdAt.getTime());
    assert.deepEqual(times, [T0, T0 + 1, T0 + 2, T0 + 3, T0 + 4, T0 + 5]);
    assert.deepEqual(
      (await store.getHistory("chat-a")).map((m) => m.content),
      ["q1", "a1", "q2", "a2", "q3", "a3"],
    );
  });

  test("invalid messages are rejected before anything is written", async () => {
    const store = createConversationStore();
    await assert.rejects(store.appendTurn("chat-a", "q", "   "), /content must be a non-empty string/);
    await assert.rejects(store.appendTurn("chat-a", "", "a"), /content must be a non-empty string/);
    await assert.rejects(store.appendTurn("", "q", "a"), /conversationId must be a non-empty string/);
    assert.deepEqual(await counts(), { conversations: 0, messages: 0 });
  });
});

describe("getHistory · matching, order, shape", () => {
  test("returns only this conversation's messages, oldest first", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    await store.appendTurn("chat-a", "a-q1", "a-a1");
    await store.appendTurn("chat-b", "b-q1", "b-a1");
    await store.appendTurn("chat-a", "a-q2", "a-a2");

    assert.deepEqual(await store.getHistory("chat-a"), [
      { role: "user", content: "a-q1" },
      { role: "assistant", content: "a-a1" },
      { role: "user", content: "a-q2" },
      { role: "assistant", content: "a-a2" },
    ]);
    assert.deepEqual((await store.getHistory("chat-b")).map((m) => m.content), ["b-q1", "b-a1"]);
  });

  test("ids are matched exactly (case-sensitive, no prefix match)", async () => {
    const store = createConversationStore();
    await store.appendTurn("chat-a", "q", "a");
    assert.deepEqual(await store.getHistory("Chat-A"), []);
    assert.deepEqual(await store.getHistory("chat"), []);
  });

  test("equal timestamps are ordered by _id (the deterministic tie-breaker)", async () => {
    const at = new Date(T0);
    const ids = Array.from({ length: 4 }, (_, i) => new mongoose.Types.ObjectId(`64f00000000000000000000${i + 1}`));
    // Inserted out of order on purpose: only the _id tie-breaker can restore it.
    await Message.insertMany(
      [3, 1, 0, 2].map((i) => ({
        _id: ids[i],
        conversationId: "chat-tie",
        role: i % 2 ? "assistant" : "user",
        content: `m${i}`,
        createdAt: at,
        updatedAt: at,
      })),
    );
    const store = createConversationStore();
    assert.deepEqual((await store.getHistory("chat-tie")).map((m) => m.content), ["m0", "m1", "m2", "m3"]);
  });

  test("plain objects with exactly role and content: no _id, no Mongoose document", async () => {
    const store = createConversationStore();
    await store.appendTurn("chat-a", "q", "a");
    const [first] = await store.getHistory("chat-a");
    assert.deepEqual(Object.keys(first), ["role", "content"]);
    assert.equal(Object.getPrototypeOf(first), Object.prototype);
    assert.equal(first instanceof mongoose.Document, false);
  });

  test("the query itself is lean and projected to role and content", async (t) => {
    const store = createConversationStore();
    await store.appendTurn("chat-a", "q", "a");
    const lean = t.mock.method(mongoose.Query.prototype, "lean");
    const select = t.mock.method(mongoose.Query.prototype, "select");
    await store.getHistory("chat-a");
    assert.equal(lean.mock.callCount(), 1);
    const projections = select.mock.calls.map((call) => JSON.stringify(call.arguments[0]));
    assert.ok(projections.includes(JSON.stringify({ role: 1, content: 1, _id: 0 })), projections.join(", "));
  });

  test("the history query uses the compound index, not a collection scan", async () => {
    const store = createConversationStore();
    await store.appendTurn("chat-a", "q", "a");
    const plan = await Message.find({ conversationId: "chat-a" }).sort({ createdAt: 1, _id: 1 }).explain("queryPlanner");
    const text = JSON.stringify(plan);
    assert.match(text, /IXSCAN/);
    assert.match(text, /conversationId_1_createdAt_1__id_1/);
    assert.doesNotMatch(text, /COLLSCAN/);
  });

  test("an unknown id reads as an empty history and creates nothing", async () => {
    const store = createConversationStore();
    assert.deepEqual(await store.getHistory("never-used"), []);
    assert.deepEqual(await store.getSummary("never-used"), { summary: "", summarizedCount: 0 });
    assert.deepEqual(await counts(), { conversations: 0, messages: 0 });
  });

  test("a new store instance (a restart) reads the same history", async () => {
    await createConversationStore().appendTurn("chat-a", "My preferred language is Python.", "Noted.");
    assert.deepEqual(await createConversationStore().getHistory("chat-a"), [
      { role: "user", content: "My preferred language is Python." },
      { role: "assistant", content: "Noted." },
    ]);
  });
});

describe("indexes", () => {
  test("Message has the compound { conversationId, createdAt, _id } index", async () => {
    const keys = (await Message.collection.indexes()).map((index) => index.key);
    assert.ok(keys.some((key) => JSON.stringify(key) === JSON.stringify({ conversationId: 1, createdAt: 1, _id: 1 })));
  });

  test("Conversation has an { updatedAt: -1, _id: 1 } index for the list", async () => {
    const keys = (await Conversation.collection.indexes()).map((index) => index.key);
    assert.ok(keys.some((key) => JSON.stringify(key) === JSON.stringify({ updatedAt: -1, _id: 1 })));
  });

  test("conversationId is a plain string reference, not an enforced foreign key", async () => {
    await Message.create({ conversationId: "no-such-conversation", role: "user", content: "orphan" });
    assert.equal(await Message.countDocuments({ conversationId: "no-such-conversation" }), 1);
    assert.equal(await Conversation.countDocuments(), 0);
  });
});

describe("rolling summary on the Conversation document", () => {
  async function conversationWith(turns) {
    const store = createConversationStore({ clock: minuteClock() });
    for (let i = 1; i <= turns; i += 1) await store.appendTurn("chat-a", `q${i}`, `a${i}`);
    return store;
  }

  test("a newer summary is stored and read back", async () => {
    const store = await conversationWith(3);
    assert.equal(await store.setSummary("chat-a", { summary: "S1", summarizedCount: 2 }), true);
    assert.deepEqual(await store.getSummary("chat-a"), { summary: "S1", summarizedCount: 2 });
  });

  test("never decreases: an older or equal summary is ignored", async () => {
    const store = await conversationWith(3);
    await store.setSummary("chat-a", { summary: "S2", summarizedCount: 4 });
    assert.equal(await store.setSummary("chat-a", { summary: "older", summarizedCount: 2 }), false);
    assert.equal(await store.setSummary("chat-a", { summary: "same", summarizedCount: 4 }), false);
    assert.deepEqual(await store.getSummary("chat-a"), { summary: "S2", summarizedCount: 4 });
  });

  test("a summary covering more messages than are stored is ignored (stale)", async () => {
    const store = await conversationWith(1);
    assert.equal(await store.setSummary("chat-a", { summary: "S", summarizedCount: 4 }), false);
    assert.equal(await store.setSummary("unknown", { summary: "S", summarizedCount: 2 }), false);
    assert.deepEqual(await counts(), { conversations: 1, messages: 2 }, "nothing created");
  });

  test("saving a summary does not change updatedAt (the list order)", async () => {
    const store = await conversationWith(2);
    const before = (await Conversation.findById("chat-a").lean()).updatedAt;
    await store.setSummary("chat-a", { summary: "S1", summarizedCount: 2 });
    assert.equal((await Conversation.findById("chat-a").lean()).updatedAt.getTime(), before.getTime());
  });

  test("bad summary updates are rejected", async () => {
    const store = await conversationWith(2);
    await assert.rejects(store.setSummary("chat-a", { summary: "", summarizedCount: 2 }), /non-empty/);
    await assert.rejects(store.setSummary("chat-a", { summary: "S", summarizedCount: 3 }), /even/);
  });
});

describe("list, read and delete", () => {
  test("listConversations: { id, title, updatedAt } only, most recently updated first", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    await store.appendTurn("chat-a", "First chat", "ok");
    await store.appendTurn("chat-b", "Second chat", "ok");
    await store.appendTurn("chat-a", "Back to the first", "ok");

    const list = await store.listConversations();
    assert.deepEqual(list.map((c) => [c.id, c.title]), [
      ["chat-a", "First chat"],
      ["chat-b", "Second chat"],
    ]);
    assert.deepEqual(Object.keys(list[0]), ["id", "title", "updatedAt"]);
    assert.ok(list[0].updatedAt instanceof Date);
    assert.ok(list[0].updatedAt > list[1].updatedAt);
  });

  test("equal updatedAt values are listed by id", async () => {
    const at = new Date(T0);
    await Conversation.insertMany(
      ["chat-c", "chat-a", "chat-b"].map((_id) => ({ _id, title: _id, createdAt: at, updatedAt: at })),
      { timestamps: false },
    );
    assert.deepEqual((await createConversationStore().listConversations()).map((c) => c.id), ["chat-a", "chat-b", "chat-c"]);
  });

  test("an empty database lists nothing", async () => {
    assert.deepEqual(await createConversationStore().listConversations(), []);
  });

  test("getMessages: null for an unknown conversation, ordered messages for a known one", async () => {
    const store = createConversationStore({ clock: minuteClock() });
    await store.appendTurn("chat-a", "q1", "a1");
    assert.equal(await store.getMessages("missing"), null);
    assert.deepEqual(await store.getMessages("chat-a"), [
      { role: "user", content: "q1" },
      { role: "assistant", content: "a1" },
    ]);
  });

  test("getMessages: a conversation without messages (left by a failed write) is known but empty", async () => {
    await Conversation.create({ _id: "chat-empty", title: "t" });
    assert.deepEqual(await createConversationStore().getMessages("chat-empty"), []);
  });

  test("deleteConversation removes the conversation and its messages only, and is idempotent", async () => {
    const store = createConversationStore();
    await store.appendTurn("chat-a", "q", "a");
    await store.appendTurn("chat-a", "q2", "a2");
    await store.appendTurn("chat-b", "q", "a");

    assert.deepEqual(await store.deleteConversation("chat-a"), { messages: 4, conversation: true });
    assert.deepEqual(await store.deleteConversation("chat-a"), { messages: 0, conversation: false });
    assert.deepEqual(await counts(), { conversations: 1, messages: 2 });
    assert.equal(await Conversation.exists({ _id: "chat-b" }).then(Boolean), true);
  });
});
