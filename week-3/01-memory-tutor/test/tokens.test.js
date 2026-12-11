import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createMemory } from "../src/memory/index.js";
import { readUsage, wasTruncated } from "../src/llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { selectHistoryWindow } from "../src/tutor/historyWindow.js";
import { normalizeText } from "../src/tutor/normalizeText.js";
import { describeTokens } from "../src/tutor/trace.js";
import { buildClient, chat, fakeModel, fakeUsage, roles, TRUNCATED_METADATA } from "./helpers.js";

const pairs = (n) =>
  Array.from({ length: n }, (_, i) => [
    { role: "user", content: `q${i + 1}` },
    { role: "assistant", content: `a${i + 1}` },
  ]).flat();

describe("usage metadata", () => {
  test("reads the fields @langchain/google sets on the AIMessage", () => {
    assert.deepEqual(readUsage({ usage_metadata: fakeUsage({ input: 812, output: 156, cached: 40 }) }), {
      input: 812,
      output: 156,
      cached: 40,
      total: 968,
    });
  });

  test("cached defaults to 0 and total to in + out when not reported", () => {
    assert.deepEqual(readUsage({ usage_metadata: { input_tokens: 10, output_tokens: 5 } }), {
      input: 10,
      output: 5,
      cached: 0,
      total: 15,
    });
  });

  test("missing or malformed metadata is null, never an estimate", () => {
    assert.equal(readUsage({ content: "hi" }), null);
    assert.equal(readUsage({ usage_metadata: { input_tokens: "12", output_tokens: 3 } }), null);
    assert.equal(readUsage(undefined), null);
  });

  test("truncation: Gemini's MAX_TOKENS finish reason, raw or normalised", () => {
    assert.equal(wasTruncated({ response_metadata: TRUNCATED_METADATA }), true);
    assert.equal(wasTruncated({ response_metadata: { finish_reason: "MAX_TOKENS" } }), true);
    assert.equal(wasTruncated({ response_metadata: { normalized_finish_reason: "length" } }), true);
    assert.equal(wasTruncated({ response_metadata: { finish_reason: "STOP", normalized_finish_reason: "stop" } }), false);
    assert.equal(wasTruncated({}), false);
  });

  test("token line format", () => {
    const usage = { input: 812, output: 156, cached: 0, total: 968 };
    assert.equal(
      describeTokens({ usage, truncated: false, sent: 12, stored: 18 }),
      "in 812 · out 156 · cached 0 · total 968 · window 12/18 msgs",
    );
    assert.equal(
      describeTokens({ usage, truncated: true, sent: 12, stored: 18 }),
      "in 812 · out 156 · cached 0 · total 968 · window 12/18 msgs · reply truncated at cap",
    );
    assert.equal(describeTokens({ usage: null, truncated: false, sent: 0, stored: 0 }), "usage not reported");
  });
});

describe("[tokens] line through the controller", () => {
  test("one line after each successful call, from the reply's metadata", async () => {
    const usage = (messages) => fakeUsage({ input: 100 * messages.length, output: 50 });
    const { http, logger } = buildClient({ model: fakeModel(undefined, { usage }) });
    await chat(http, "chat-a", "q1");
    await chat(http, "chat-a", "q2");

    assert.deepEqual(
      logger.lines.filter((line) => line.startsWith("[tokens]")),
      [
        "[tokens] conv=chat-a → in 200 · out 50 · cached 0 · total 250 · window 0/0 msgs",
        "[tokens] conv=chat-a → in 400 · out 50 · cached 0 · total 450 · window 2/2 msgs",
      ],
    );
  });

  test("missing metadata is reported as such", async () => {
    const { http, logger } = buildClient();
    await chat(http, "chat-a", "hi");
    assert.equal(logger.lines.at(-1), "[tokens] conv=chat-a → usage not reported");
  });

  test("a truncated reply is still returned and stored, and flagged in the log", async () => {
    const { http, logger, memory } = buildClient({
      model: fakeModel("A reply cut off mid", { usage: fakeUsage({ output: 800 }), truncated: true }),
    });
    const res = await chat(http, "chat-a", "Explain everything about JavaScript.");

    assert.equal(res.status, 200);
    assert.equal(res.body.response, "A reply cut off mid");
    assert.equal(memory.count("chat-a"), 2);
    assert.match(logger.lines.at(-1), / · reply truncated at cap$/);
  });

  test("no [tokens] line for a failed call", async () => {
    const { http, logger } = buildClient({ model: fakeModel(new Error("down")) });
    await chat(http, "chat-a", "hi");
    assert.ok(!logger.lines.some((line) => line.startsWith("[tokens]")));
  });
});

describe("history window", () => {
  test("keeps the latest whole pairs and reports how many were left out", () => {
    const { sent, omitted } = selectHistoryWindow(pairs(5), 4);
    assert.deepEqual(sent.map((m) => m.content), ["q4", "a4", "q5", "a5"]);
    assert.equal(omitted, 6);
  });

  test("never starts with an assistant message (never splits a pair)", () => {
    const history = [{ role: "assistant", content: "orphan" }, ...pairs(3)];
    const { sent } = selectHistoryWindow(history, 5);
    assert.equal(sent[0].role, "user");
    assert.deepEqual(sent.map((m) => m.content), ["q2", "a2", "q3", "a3"]);
  });

  test("0 means unlimited; short histories are sent whole", () => {
    assert.equal(selectHistoryWindow(pairs(50), 0).sent.length, 100);
    assert.deepEqual(selectHistoryWindow(pairs(2), 12), { sent: pairs(2), omitted: 0 });
  });

  test("only the model input is windowed: storage keeps the full history", async () => {
    const { http, model, memory, logger } = buildClient({ historyWindow: 4 });
    for (let i = 1; i <= 4; i += 1) await chat(http, "chat-a", `q${i}`);

    const lastInput = model.calls.at(-1).messages;
    assert.deepEqual(roles(lastInput), ["system", "human", "ai", "human", "ai", "human"]);
    assert.deepEqual(lastInput.slice(1).map((m) => m.content), ["q2", "Reply 2 to: q2", "q3", "Reply 3 to: q3", "q4"]);
    assert.equal(memory.count("chat-a"), 8, "all four turns stored");
    assert.match(logger.lines.at(-3), /\[system\] tutor prompt \| … 2 earlier messages not sent \(window 4\) \| \[user\] "q2"/);
  });

  test("the current prompt is always sent, even with the smallest window", async () => {
    const { http, model } = buildClient({ historyWindow: 2 });
    for (let i = 1; i <= 3; i += 1) await chat(http, "chat-a", `q${i}`);
    assert.equal(model.calls.at(-1).messages.at(-1).content, "q3");
    assert.deepEqual(roles(model.calls.at(-1).messages), ["system", "human", "ai", "human"]);
  });

  test("acceptance still holds with the default window: preference recall and 'simplify the previous example'", async () => {
    const { http, model } = buildClient();
    await chat(http, "chat-a", "My preferred language is JavaScript.");
    await chat(http, "chat-a", "Explain closures with an example.");
    await chat(http, "chat-a", "Simplify the previous example.");
    await chat(http, "chat-a", "Which language do I prefer?");

    const sent = model.calls.at(-1).messages.map((m) => m.content);
    assert.ok(sent.includes("My preferred language is JavaScript."));
    assert.ok(sent.includes("Reply 2 to: Explain closures with an example."));
  });

  test("opt-out (window 0) reproduces the brief's baseline: the full stored history every turn", async () => {
    const { http, model, memory } = buildClient({ historyWindow: 0 });
    for (let i = 1; i <= 10; i += 1) await chat(http, "chat-a", `q${i}`);

    const lastInput = model.calls.at(-1).messages;
    assert.equal(lastInput.length, 1 + memory.count("chat-a") - 2 + 1, "system + 18 stored + current");
    assert.deepEqual(
      lastInput.slice(1, -1).map((m) => m.content),
      memory.get("chat-a").slice(0, -2).map((m) => m.content),
    );
    assert.equal(lastInput.filter((m) => m.type === "system").length, 1, "only the tutor prompt, no summary message");
  });

  test("applies to the shared array as well", async () => {
    const memory = createMemory("array");
    memory.clear("reset");
    const { http, model } = buildClient({ memory, historyWindow: 2 });
    await chat(http, "chat-a", "qa");
    await chat(http, "chat-b", "qb");
    await chat(http, "chat-c", "qc");
    assert.deepEqual(model.calls.at(-1).messages.slice(1).map((m) => m.content), ["qb", "Reply 2 to: qb", "qc"]);
    memory.clear("reset");
  });
});

describe("stable prefix for implicit caching", () => {
  test("the system message is byte-identical across calls and conversations", async () => {
    const { http, model } = buildClient({ historyWindow: 0 });
    await chat(http, "chat-a", "q1");
    await chat(http, "chat-b", "q2");
    await chat(http, "chat-a", "q3");

    for (const call of model.calls) {
      assert.equal(call.messages[0].type, "system");
      assert.equal(call.messages[0].content, TUTOR_SYSTEM_PROMPT);
    }
    assert.equal(model.calls.filter((call) => call.messages.filter((m) => m.type === "system").length !== 1).length, 0);
  });

  test("each turn's input starts with the previous turn's input (append-only prefix)", async () => {
    const { http, model } = buildClient({ historyWindow: 0 });
    for (const prompt of ["q1", "q2", "q3"]) await chat(http, "chat-a", prompt);

    const [first, second, third] = model.calls.map((call) => call.messages.map((m) => [m.type, m.content]));
    assert.deepEqual(second.slice(0, first.length), first);
    assert.deepEqual(third.slice(0, second.length), second);
  });

  test("the prompt has no per-request content and stays short (well under 200 tokens)", () => {
    assert.doesNotMatch(TUTOR_SYSTEM_PROMPT, /\d{4}-\d{2}-\d{2}|\$\{|conversationId/);
    // About 4 characters per token for English text: 700 characters is roughly 175 tokens.
    assert.ok(TUTOR_SYSTEM_PROMPT.length < 700, `${TUTOR_SYSTEM_PROMPT.length} characters`);
  });
});

describe("whitespace normalisation", () => {
  test("trims and collapses 3+ blank lines to one; 1–2 blank lines are kept", () => {
    assert.equal(normalizeText("  \n\nfirst\n\n\n\n\nsecond\n\n\nthird\n\nfourth\n  "), "first\n\nsecond\n\n\nthird\n\nfourth");
    assert.equal(normalizeText("a\n\n\nb"), "a\n\n\nb");
  });

  test("whitespace-only lines count as blank; CRLF becomes LF", () => {
    assert.equal(normalizeText("a\r\n \r\n\t\r\n  \r\n\r\nb"), "a\n\nb");
  });

  test("indentation and everything inside fenced code blocks is left exactly as written", () => {
    const code = "```python\ndef f():\n    x = 1\n\n\n\n\n    return x\n```";
    assert.equal(normalizeText(`Look:\n${code}\n\n\n\n\nThanks`), `Look:\n${code}\n\nThanks`);
    assert.equal(normalizeText("~~~\n  a\n\n\n\n  b\n~~~"), "~~~\n  a\n\n\n\n  b\n~~~");
  });

  test("the prompt is normalised before it is sent and stored", async () => {
    const { http, model, memory } = buildClient();
    await chat(http, "chat-a", "  Question\n\n\n\n\n\nmore  ");
    assert.equal(model.calls[0].messages.at(-1).content, "Question\n\nmore");
    assert.equal(memory.get("chat-a")[0].content, "Question\n\nmore");
  });

  test("the reply is normalised the same way before it is returned and stored", async () => {
    const { http, memory } = buildClient({ model: fakeModel("Answer\n\n\n\n\nDone") });
    const res = await chat(http, "chat-a", "hi");
    assert.equal(res.body.response, "Answer\n\nDone");
    assert.equal(memory.get("chat-a")[1].content, "Answer\n\nDone");
  });
});
