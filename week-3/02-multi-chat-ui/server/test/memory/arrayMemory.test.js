// Bonus: dependency-free unit tests for the stage 2 shared array (node:test + node:assert only).
// These tests pass when the array LEAKS: that is the behaviour stage 2 exists to demonstrate.
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createArrayMemory } from "../../src/memory/arrayMemory.js";

const turn = (question, answer) => [
  { role: "user", content: question },
  { role: "assistant", content: answer },
];

describe("array memory (one module-level array, unsafe on purpose)", () => {
  let memory;
  beforeEach(() => {
    memory = createArrayMemory();
    memory.clear("reset"); // the array outlives each test because it is module-level
  });

  test("reports its mode", () => {
    assert.equal(memory.mode, "array");
  });

  test("LEAK: chat B reads what chat A said", () => {
    memory.append("chat-a", turn("My name is Misha and my favourite snack is mango.", "Nice to meet you, Misha!"));

    const seenByB = memory.get("chat-b");
    assert.equal(seenByB.length, 2);
    assert.match(seenByB[0].content, /Misha/, "chat B's model input would contain chat A's synthetic name");
  });

  test("LEAK: every conversation's messages are interleaved in one list", () => {
    memory.append("chat-a", turn("My preferred language is JavaScript.", "JavaScript, got it."));
    memory.append("chat-b", turn("My preferred language is Python.", "Python, got it."));

    const contents = memory.get("chat-a").map((m) => m.content);
    assert.deepEqual(contents, [
      "My preferred language is JavaScript.",
      "JavaScript, got it.",
      "My preferred language is Python.",
      "Python, got it.",
    ]);
  });

  test("LEAK: two separate createArrayMemory() calls still share one array", () => {
    createArrayMemory().append("chat-a", turn("q", "a"));
    assert.equal(createArrayMemory().count("anything"), 2);
  });

  test("UNSAFE CLEAR: clearing chat A also wipes chat B", () => {
    memory.append("chat-a", turn("qa", "aa"));
    memory.append("chat-b", turn("qb", "ab"));

    assert.equal(memory.clear("chat-a"), 4, "removed every conversation's messages");
    assert.deepEqual(memory.get("chat-b"), []);
  });

  test("grows without bound: nothing ever removes old messages except a clear", () => {
    for (let i = 0; i < 50; i += 1) memory.append(`chat-${i}`, turn(`q${i}`, `a${i}`));
    assert.equal(memory.count("chat-0"), 100);
  });

  test("still returns copies and stores frozen entries", () => {
    memory.append("chat-a", turn("q", "a"));
    const copy = memory.get("chat-a");
    copy[0].content = "changed";
    copy.length = 0;
    assert.deepEqual(memory.get("chat-a"), turn("q", "a"));
  });

  test("validates like the other stages", () => {
    assert.throws(() => memory.append("chat-a", [{ role: "tool", content: "x" }]), /role/);
    assert.throws(() => memory.get(""), /conversationId/);
    assert.equal(memory.count("chat-a"), 0);
  });
});
