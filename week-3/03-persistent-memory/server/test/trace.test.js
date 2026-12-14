import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { describeModelInput, MAX_TRACED_HISTORY } from "../src/tutor/trace.js";
import { buildClient, chat, fakeModel, fakeUsage, steppingClock, useDatabase } from "./helpers.js";

useDatabase();

describe("describeModelInput", () => {
  test("names the system prompt, previews each message and stars the current prompt", () => {
    const line = describeModelInput([
      new SystemMessage("very long system prompt that must not be printed"),
      new HumanMessage("My preferred language is JavaScript."),
      new AIMessage("Great choice!"),
      new HumanMessage("Which language do I prefer?"),
    ]);
    assert.equal(
      line,
      '4 messages: [system] tutor prompt | [user] "My preferred language is JavaScript." | [assistant] "Great choice!" | [user*] "Which language do I prefer?"',
    );
  });

  test("previews are one line and cut at 50 characters", () => {
    const line = describeModelInput([new SystemMessage("s"), new HumanMessage(`line one\n\n${"x".repeat(80)}`)]);
    const preview = JSON.parse(line.split("[user*] ")[1]);
    assert.equal(preview.length, 50);
    assert.ok(preview.startsWith("line one x"));
    assert.ok(preview.endsWith("…"));
  });

  test("long histories show only the latest messages and count the rest", () => {
    const history = Array.from({ length: 10 }, (_, i) => (i % 2 ? new AIMessage(`a${i}`) : new HumanMessage(`q${i}`)));
    const line = describeModelInput([new SystemMessage("s"), ...history, new HumanMessage("now")]);
    assert.match(line, /^12 messages: \[system\] tutor prompt \| … 4 more sent, not previewed \| \[user\] "q4"/);
    assert.equal(line.split(" | ").length, 1 + 1 + MAX_TRACED_HISTORY + 1);
  });

  test("quotes inside messages stay readable", () => {
    const line = describeModelInput([new SystemMessage("s"), new HumanMessage('say "hi"')]);
    assert.ok(line.endsWith('[user*] "say \\"hi\\""'));
  });
});

describe("terminal trace through the controller", () => {
  test("every line of two turns: [db] read, [trace], [db] write, [tutor], [tokens]", async () => {
    const model = fakeModel("x".repeat(412), { usage: fakeUsage({ input: 812, output: 156 }) });
    const { http, logger } = buildClient({ model, now: steppingClock(1800) });
    await chat(http, "chat-a", "My preferred language is JavaScript.");
    await chat(http, "chat-a", "Which language do I prefer?");

    assert.deepEqual(logger.lines, [
      "[db] conv=chat-a → history 0 messages (lean, role/content) · 1800ms",
      '[trace] conv=chat-a → 2 messages: [system] tutor prompt | [user*] "My preferred language is JavaScript."',
      '[db] conv=chat-a → new conversation "My preferred language is JavaScript." · messages now 2',
      "[tutor] conv=chat-a → reply 412 chars · model 1.8s · history now 2 messages",
      "[tokens] conv=chat-a → in 812 · out 156 · cached 0 · total 968 · window 0/0 msgs",
      "[db] conv=chat-a → history 2 messages (lean, role/content) · 1800ms",
      `[trace] conv=chat-a → 4 messages: [system] tutor prompt | [user] "My preferred language is JavaScript." | [assistant] "${"x".repeat(49)}…" | [user*] "Which language do I prefer?"`,
      "[db] conv=chat-a → existing conversation · messages now 4 · title kept",
      "[tutor] conv=chat-a → reply 412 chars · model 1.8s · history now 4 messages",
      "[tokens] conv=chat-a → in 812 · out 156 · cached 0 · total 968 · window 2/2 msgs",
    ]);
  });

  test("the new-conversation line previews the title on one line, cut at 40 characters", async () => {
    const { http, logger } = buildClient();
    await chat(http, "chat-a", "Explain closures\nwith a small example, please, in JavaScript.");
    assert.ok(logger.lines.includes('[db] conv=chat-a → new conversation "Explain closures with a small example, …" · messages now 2'));
  });

  test("failure line names the outcome and the unchanged history, never the error text", async () => {
    const { http, logger } = buildClient({ model: fakeModel(new Error("key=secret-123")), now: steppingClock(800) });
    await chat(http, "chat-a", "hi");
    assert.equal(logger.lines.at(-1), "[tutor] conv=chat-a → 502 model failed (Error) · 0.8s · history unchanged (0 messages)");
    assert.doesNotMatch(logger.lines.join("\n"), /secret-123/);
    assert.ok(!logger.lines.some((line) => /new conversation|existing conversation/.test(line)), "no write line");
  });

  test("timeouts are named as such", async () => {
    const timeout = Object.assign(new Error("aborted"), { name: "TimeoutError" });
    const { http, logger } = buildClient({ model: fakeModel(timeout), now: steppingClock(800) });
    await chat(http, "chat-a", "hi");
    assert.match(logger.lines.at(-1), /→ 502 model timed out · 0.8s · history unchanged/);
  });

  test("empty replies are logged as such", async () => {
    const { http, logger } = buildClient({ model: fakeModel(""), now: steppingClock(800) });
    await chat(http, "chat-a", "hi");
    assert.equal(logger.lines.at(-1), "[tutor] conv=chat-a → 502 empty reply · model 0.8s · history unchanged (0 messages)");
  });

  test("API lines for the history routes", async () => {
    const { http, logger } = buildClient();
    await chat(http, "chat-a", "hi");
    await chat(http, "chat-b", "hi");
    await http.get("/api/conversations");
    await http.get("/api/conversations/chat-a/messages");
    await http.get("/api/conversations/nobody/messages");
    await http.get("/api/conversations/bad.id/messages");
    assert.deepEqual(logger.lines.slice(-4), [
      "[api] GET /api/conversations → 2 conversations",
      "[api] GET /api/conversations/chat-a/messages → 2 messages",
      "[api] GET /api/conversations/nobody/messages → 404 unknown conversation",
      "[api] GET /api/conversations/:id/messages → 400 invalid id",
    ]);
  });
});
