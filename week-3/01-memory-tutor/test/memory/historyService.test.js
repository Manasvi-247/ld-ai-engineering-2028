// Bonus: dependency-free unit tests for the Map history service (node:test + node:assert only).
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHistoryService } from "../../src/memory/historyService.js";

const turn = (question, answer) => [
  { role: "user", content: question },
  { role: "assistant", content: answer },
];

describe("history service (Map keyed by conversationId)", () => {
  let history;
  beforeEach(() => {
    history = createHistoryService();
  });

  test("reports its mode", () => {
    assert.equal(history.mode, "map");
  });

  test("append then get returns the messages in chronological order", () => {
    history.append("chat-a", turn("My preferred language is JavaScript.", "Noted: JavaScript."));
    history.append("chat-a", turn("Which language do I prefer?", "JavaScript."));

    assert.deepEqual(history.get("chat-a"), [
      { role: "user", content: "My preferred language is JavaScript." },
      { role: "assistant", content: "Noted: JavaScript." },
      { role: "user", content: "Which language do I prefer?" },
      { role: "assistant", content: "JavaScript." },
    ]);
  });

  test("append returns the new message count, and count matches it", () => {
    assert.equal(history.append("chat-a", turn("q1", "a1")), 2);
    assert.equal(history.append("chat-a", turn("q2", "a2")), 4);
    assert.equal(history.count("chat-a"), 4);
  });

  test("get returns copies: changing the result never changes the stored history", () => {
    history.append("chat-a", turn("q1", "a1"));

    const first = history.get("chat-a");
    first.push({ role: "user", content: "injected" });
    first[0].content = "changed";
    first.length = 0;

    assert.deepEqual(history.get("chat-a"), turn("q1", "a1"));
    assert.notEqual(history.get("chat-a"), history.get("chat-a"), "a new array every call");
  });

  test("append stores copies: changing the caller's objects afterwards has no effect", () => {
    const messages = turn("q1", "a1");
    history.append("chat-a", messages);
    messages[0].content = "changed later";
    messages.push({ role: "user", content: "pushed later" });

    assert.deepEqual(history.get("chat-a"), turn("q1", "a1"));
  });

  test("conversations are isolated: each id only sees its own messages", () => {
    history.append("chat-a", turn("My preferred language is JavaScript.", "JavaScript it is."));
    history.append("chat-b", turn("My preferred language is Python.", "Python it is."));

    assert.deepEqual(history.get("chat-a"), turn("My preferred language is JavaScript.", "JavaScript it is."));
    assert.deepEqual(history.get("chat-b"), turn("My preferred language is Python.", "Python it is."));
    assert.ok(!JSON.stringify(history.get("chat-b")).includes("JavaScript"));
  });

  test("ids are exact: case and similar-looking ids are different conversations", () => {
    history.append("chat-a", turn("q", "a"));
    assert.deepEqual(history.get("Chat-A"), []);
    assert.deepEqual(history.get("chat-a-2"), []);
  });

  test("clearing one conversation leaves the others untouched", () => {
    history.append("chat-a", turn("qa", "aa"));
    history.append("chat-b", turn("qb", "ab"));

    assert.equal(history.clear("chat-a"), 2, "returns how many messages were removed");
    assert.deepEqual(history.get("chat-a"), []);
    assert.equal(history.has("chat-a"), false);
    assert.deepEqual(history.get("chat-b"), turn("qb", "ab"));
  });

  test("a cleared id starts again from an empty history", () => {
    history.append("chat-a", turn("old", "old reply"));
    history.clear("chat-a");
    history.append("chat-a", turn("new", "new reply"));
    assert.deepEqual(history.get("chat-a"), turn("new", "new reply"));
  });

  test("unseen id: get returns an empty array and does not create an entry", () => {
    assert.deepEqual(history.get("never-used"), []);
    assert.equal(history.count("never-used"), 0);
    assert.equal(history.has("never-used"), false);
    assert.equal(history.size, 0, "reads never add keys to the Map");
  });

  test("unseen id: clear is a harmless no-op that returns 0", () => {
    history.append("chat-b", turn("qb", "ab"));
    assert.equal(history.clear("never-used"), 0);
    assert.equal(history.size, 1);
  });

  test("the first successful append creates the entry", () => {
    history.append("chat-new", turn("q", "a"));
    assert.equal(history.has("chat-new"), true);
    assert.equal(history.size, 1);
  });

  test("an invalid batch stores nothing, not even its valid first message", () => {
    assert.throws(
      () => history.append("chat-a", [{ role: "user", content: "q" }, { role: "assistant", content: "  " }]),
      /content must be a non-empty string/,
    );
    assert.deepEqual(history.get("chat-a"), []);
    assert.equal(history.has("chat-a"), false);
  });

  test("rejects unknown roles, empty batches and bad ids", () => {
    assert.throws(() => history.append("chat-a", [{ role: "system", content: "x" }]), /role must be one of user, assistant/);
    assert.throws(() => history.append("chat-a", []), /non-empty array/);
    assert.throws(() => history.append("chat-a", "not an array"), /non-empty array/);
    assert.throws(() => history.get(""), /conversationId/);
    assert.throws(() => history.get(42), /conversationId/);
  });

  test("two services never share data (a new service is what a restart gives you)", () => {
    history.append("chat-a", turn("q", "a"));
    const afterRestart = createHistoryService();
    assert.deepEqual(afterRestart.get("chat-a"), []);
    assert.equal(afterRestart.size, 0);
  });
});
