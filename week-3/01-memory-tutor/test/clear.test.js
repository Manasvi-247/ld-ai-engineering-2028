import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createMemory } from "../src/memory/index.js";
import { buildClient, chat, roles } from "./helpers.js";

function clear(http, id) {
  return http.delete(`/api/tutor/conversations/${id}`);
}

describe("DELETE /api/tutor/conversations/:id · map", () => {
  test("204 with an empty body; the next turn on that id starts from an empty history", async () => {
    const { http, model, memory } = buildClient();
    await chat(http, "chat-a", "My preferred language is JavaScript.");

    const res = await clear(http, "chat-a");
    assert.equal(res.status, 204);
    assert.equal(res.text, "");
    assert.equal(memory.has("chat-a"), false);

    await chat(http, "chat-a", "Which language do I prefer?");
    assert.deepEqual(roles(model.calls.at(-1).messages), ["system", "human"]);
  });

  test("clearing A leaves B's history and B's next model input unchanged", async () => {
    const { http, model, memory, logger } = buildClient();
    await chat(http, "chat-a", "My preferred language is JavaScript.");
    await chat(http, "chat-b", "My preferred language is Python.");
    const bBefore = memory.get("chat-b");

    await clear(http, "chat-a");
    assert.deepEqual(memory.get("chat-b"), bBefore);
    assert.match(logger.lines.at(-1), /\[memory\] conv=chat-a → 204 cleared 2 messages · other conversations untouched/);

    await chat(http, "chat-b", "Which language do I prefer?");
    const sent = model.calls.at(-1).messages;
    assert.deepEqual(roles(sent), ["system", "human", "ai", "human"]);
    assert.equal(sent[1].content, "My preferred language is Python.");
  });

  test("unknown id is also 204 (idempotent) and creates nothing", async () => {
    const { http, memory, logger } = buildClient();
    assert.equal((await clear(http, "never-used")).status, 204);
    assert.equal((await clear(http, "never-used")).status, 204);
    assert.equal(memory.size, 0);
    assert.match(logger.lines.at(-1), /nothing stored for this id/);
  });

  test("invalid id → 400 and nothing is cleared", async () => {
    const { http, memory } = buildClient();
    await chat(http, "chat-a", "hi");
    for (const id of ["chat%20a", "a".repeat(101), "chat.a"]) {
      const res = await clear(http, id);
      assert.equal(res.status, 400, id);
      assert.match(res.body.error, /conversation id in the URL must be 1–100 characters/);
    }
    assert.equal(memory.count("chat-a"), 2);
  });
});

describe("DELETE in the other stages", () => {
  test("stateless: no-op 204", async () => {
    const { http, logger } = buildClient({ mode: "stateless" });
    assert.equal((await clear(http, "chat-a")).status, 204);
    assert.match(logger.lines.at(-1), /no-op: stateless mode stores nothing/);
  });

  test("array: 204, but it empties the SHARED array, wiping chat B as well", async () => {
    const memory = createMemory("array");
    memory.clear("reset");
    const { http, logger } = buildClient({ memory });
    await chat(http, "chat-a", "qa");
    await chat(http, "chat-b", "qb");

    assert.equal((await clear(http, "chat-a")).status, 204);
    assert.equal(memory.count("chat-b"), 0, "chat B lost its history although only A was cleared");
    assert.match(logger.lines.at(-1), /cleared the SHARED array: 4 messages from every conversation/);
  });
});
