import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { createMemory } from "../src/memory/index.js";
import { describeModelInput, MAX_TRACED_HISTORY } from "../src/tutor/trace.js";
import { buildClient, chat, fakeModel, fakeUsage, steppingClock } from "./helpers.js";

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
  test("map: trace before the call, summary and tokens after it", async () => {
    const model = fakeModel("x".repeat(412), { usage: fakeUsage({ input: 812, output: 156 }) });
    const { http, logger } = buildClient({ model, now: steppingClock(1800) });
    await chat(http, "chat-a", "My preferred language is JavaScript.");
    await chat(http, "chat-a", "Which language do I prefer?");

    assert.deepEqual(logger.lines.slice(3), [
      `[trace] map conv=chat-a → 4 messages: [system] tutor prompt | [user] "My preferred language is JavaScript." | [assistant] "${"x".repeat(49)}…" | [user*] "Which language do I prefer?"`,
      "[tutor] conv=chat-a → reply 412 chars · model 1.8s · history now 4 messages",
      "[tokens] conv=chat-a → in 812 · out 156 · cached 0 · total 968 · window 2/2 msgs",
    ]);
  });

  test("stateless: two messages and nothing stored", async () => {
    const { http, logger } = buildClient({ mode: "stateless", model: fakeModel("ok"), now: steppingClock(500) });
    await chat(http, "chat-a", "Which language do I prefer?");
    assert.deepEqual(logger.lines, [
      '[trace] stateless conv=chat-a → 2 messages: [system] tutor prompt | [user*] "Which language do I prefer?"',
      "[tutor] conv=chat-a → reply 2 chars · model 0.5s · nothing stored (stateless)",
      "[tokens] conv=chat-a → usage not reported",
    ]);
  });

  test("array: chat B's trace shows chat A's message (the leak, visible in the terminal)", async () => {
    const memory = createMemory("array");
    memory.clear("reset");
    const { http, logger } = buildClient({ memory, model: fakeModel("ok"), now: steppingClock(500) });
    await chat(http, "chat-a", "My name is Misha.");
    await chat(http, "chat-b", "What is my name?");

    assert.equal(
      logger.lines[3],
      '[trace] array conv=chat-b → 4 messages: [system] tutor prompt | [user] "My name is Misha." | [assistant] "ok" | [user*] "What is my name?"',
    );
    assert.equal(logger.lines[4], "[tutor] conv=chat-b → reply 2 chars · model 0.5s · shared history now 4 messages");
    memory.clear("reset");
  });

  test("failure line names the outcome and the unchanged history, never the error text", async () => {
    const { http, logger } = buildClient({ model: fakeModel(new Error("key=secret-123")), now: steppingClock(800) });
    await chat(http, "chat-a", "hi");
    assert.equal(logger.lines.at(-1), "[tutor] conv=chat-a → 502 model failed (Error) · 0.8s · history unchanged (0 messages)");
    assert.doesNotMatch(logger.lines.join("\n"), /secret-123/);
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
});
