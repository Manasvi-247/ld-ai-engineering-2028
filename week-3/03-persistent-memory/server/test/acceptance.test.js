// The brief's acceptance table, one test per row, against the real routes, the real
// Mongoose models and an in-memory MongoDB. A fake model stands in for Gemini.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { CONNECT_OPTIONS } from "../src/db.js";
import { Conversation } from "../src/models/Conversation.js";
import { buildClient, chat, counts, fakeModel, shape, useDatabase } from "./helpers.js";

const db = useDatabase();

const PREFERENCE = "I'm a beginner. My preferred language is Python.";
const ASK = "Which language do I prefer?";

describe("brief acceptance tests", () => {
  test("fresh ID, successful first turn → one conversation and two message documents", async () => {
    const { http } = buildClient();
    const res = await chat(http, "fresh-1", PREFERENCE);
    assert.equal(res.status, 200);
    assert.deepEqual(await counts(), { conversations: 1, messages: 2 });
  });

  test("second turn with the same ID → same metadata, four message documents", async () => {
    const { http } = buildClient();
    await chat(http, "same-1", PREFERENCE);
    const before = await Conversation.findById("same-1").lean();
    await chat(http, "same-1", ASK);
    const after = await Conversation.findById("same-1").lean();

    assert.deepEqual(await counts(), { conversations: 1, messages: 4 });
    assert.equal(after._id, before._id);
    assert.equal(after.title, before.title);
    assert.equal(after.createdAt.getTime(), before.createdAt.getTime());
    assert.ok(after.updatedAt > before.updatedAt, "latest activity moved");
  });

  test("restart the backend and reuse the ID → the stored history informs the response", async () => {
    await chat(buildClient().http, "restart-1", PREFERENCE);
    // A "restart": the process drops its connection and every in-memory object, then
    // a new app and store connect to the same database.
    await mongoose.disconnect();
    await mongoose.connect(db.uri(), CONNECT_OPTIONS);

    const model = fakeModel((messages) => (messages.some((m) => /Python/.test(m.content)) ? "You prefer Python." : "I don't know."));
    const restarted = buildClient({ model });
    const res = await chat(restarted.http, "restart-1", ASK);

    assert.equal(res.body.response, "You prefer Python.");
    assert.deepEqual(shape(model.calls[0].messages), [
      ["system", TUTOR_SYSTEM_PROMPT],
      ["human", PREFERENCE],
      ["ai", `Reply 1 to: ${PREFERENCE}`],
      ["human", ASK],
    ]);
  });

  test("send a different ID → no messages from the first conversation in context", async () => {
    const { http, model } = buildClient();
    await chat(http, "first-1", PREFERENCE);
    await chat(http, "other-1", ASK);

    const sent = model.calls[1].messages;
    assert.deepEqual(shape(sent), [
      ["system", TUTOR_SYSTEM_PROMPT],
      ["human", ASK],
    ]);
    assert.doesNotMatch(JSON.stringify(shape(sent)), /Python/);
  });

  test("list conversations → correct titles, latest activity first", async () => {
    const { http } = buildClient();
    await chat(http, "list-a", "Explain closures with a small example.");
    await chat(http, "list-b", PREFERENCE);
    await chat(http, "list-a", "Simplify the previous example.");

    const res = await http.get("/api/conversations");
    assert.deepEqual(
      res.body.map(({ id, title }) => ({ id, title })),
      [
        { id: "list-a", title: "Explain closures with a small example." },
        { id: "list-b", title: PREFERENCE },
      ],
    );
    assert.ok(Date.parse(res.body[0].updatedAt) > Date.parse(res.body[1].updatedAt));
  });

  test("read existing conversation → ordered messages", async () => {
    const { http } = buildClient();
    await chat(http, "read-1", PREFERENCE);
    await chat(http, "read-1", ASK);

    const res = await http.get("/api/conversations/read-1/messages");
    assert.equal(res.status, 200);
    assert.equal(res.body.conversationId, "read-1");
    assert.deepEqual(
      res.body.messages.map((m) => [m.role, m.content]),
      [
        ["user", PREFERENCE],
        ["assistant", `Reply 1 to: ${PREFERENCE}`],
        ["user", ASK],
        ["assistant", `Reply 2 to: ${ASK}`],
      ],
    );
  });

  test("read unknown conversation → HTTP 404", async () => {
    const { http } = buildClient();
    const res = await http.get("/api/conversations/unknown-1/messages");
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: "Conversation not found." });
  });

  test("provider failure → no new successful turn written", async () => {
    await chat(buildClient().http, "fail-1", PREFERENCE);
    const before = await counts();
    const failing = buildClient({ model: fakeModel(new Error("provider down")) });
    const res = await chat(failing.http, "fail-1", ASK);
    const fresh = await chat(failing.http, "fail-new", ASK);

    assert.equal(res.status, 502);
    assert.equal(fresh.status, 502);
    assert.deepEqual(await counts(), before);
  });

  test("database unavailable → controlled HTTP 500, no false success", async (t) => {
    const { http, model } = buildClient();
    await mongoose.disconnect();
    t.after(() => mongoose.connect(db.uri(), CONNECT_OPTIONS));

    const res = await chat(http, "down-1", PREFERENCE);
    assert.equal(res.status, 500);
    assert.deepEqual(Object.keys(res.body), ["error"]);
    assert.equal("response" in res.body, false);
    assert.equal(model.calls.length, 0, "the model is never called without the history");
  });
});
