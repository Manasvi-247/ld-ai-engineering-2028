import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SUMMARY_HEADING, SUMMARY_SYSTEM_PROMPT } from "../src/prompts/summaryPrompt.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { createConversationStore } from "../src/memory/conversationStore.js";
import { planContext } from "../src/tutor/contextPlan.js";
import { buildClient, chat, fakeModel, fakeUsage, roles, useDatabase } from "./helpers.js";

useDatabase();

const isSummaryCall = (messages) => messages[0].content === SUMMARY_SYSTEM_PROMPT;
const tutorCalls = (model) => model.calls.filter((call) => !isSummaryCall(call.messages));
const summaryCalls = (model) => model.calls.filter((call) => isSummaryCall(call.messages));

/** One fake model for both roles: summariser calls get "Summary <n>", tutor calls the usual reply. */
function dualModel({ summaryReply, tutorReply, usage } = {}) {
  let summaries = 0;
  return fakeModel(
    (messages) => {
      if (isSummaryCall(messages)) {
        summaries += 1;
        if (summaryReply instanceof Error) throw summaryReply;
        return summaryReply ?? `Summary ${summaries}: student prefers JavaScript`;
      }
      if (tutorReply instanceof Error) throw tutorReply;
      return tutorReply ?? `Reply to: ${messages.at(-1).content}`;
    },
    { usage },
  );
}

const ON = Object.freeze({ enabled: true, minBatch: 2 });
const pairs = (n) =>
  Array.from({ length: n }, (_, i) => [
    { role: "user", content: `q${i + 1}` },
    { role: "assistant", content: `a${i + 1}` },
  ]).flat();
const NO_SUMMARY = Object.freeze({ summary: "", summarizedCount: 0 });

describe("planContext", () => {
  test("summary off: the plain window, nothing to summarise", () => {
    const plan = planContext(pairs(4), NO_SUMMARY, { window: 4, summary: { enabled: false, minBatch: 2 } });
    assert.deepEqual(plan, { sendFrom: 4, summaryText: "", covered: 0, toSummarize: null });
  });

  test("window 0 means unlimited: everything is sent, no summary", () => {
    const plan = planContext(pairs(5), NO_SUMMARY, { window: 0, summary: ON });
    assert.equal(plan.sendFrom, 0);
    assert.equal(plan.toSummarize, null);
  });

  test("below the batch size, older messages are still sent in full", () => {
    const plan = planContext(pairs(3), NO_SUMMARY, { window: 4, summary: { enabled: true, minBatch: 4 } });
    assert.deepEqual(plan, { sendFrom: 0, summaryText: "", covered: 0, toSummarize: null });
  });

  test("at the batch size, the messages leaving the window are handed to the summariser", () => {
    const history = pairs(3);
    const plan = planContext(history, NO_SUMMARY, { window: 4, summary: ON });
    assert.deepEqual(plan.toSummarize, { previous: "", messages: history.slice(0, 2), newCount: 2 });
    assert.equal(plan.sendFrom, 0, "fallback if the summariser fails: send everything");
  });

  test("incremental: the previous summary is passed in and only new messages are added", () => {
    const history = pairs(4);
    const stored = { summary: "S1", summarizedCount: 2 };
    const plan = planContext(history, stored, { window: 4, summary: ON });
    assert.deepEqual(plan.toSummarize, { previous: "S1", messages: history.slice(2, 4), newCount: 4 });
    assert.deepEqual([plan.sendFrom, plan.summaryText, plan.covered], [2, "S1", 2]);
  });
});

describe("rolling summary over HTTP", () => {
  async function talk(http, id, n, start = 1) {
    for (let i = start; i < start + n; i += 1) assert.equal((await chat(http, id, `q${i}`)).status, 200);
  }

  test("a due batch is summarised and the summary is sent as a second system message", async () => {
    const model = dualModel();
    const { http, store, logger } = buildClient({ model, historyWindow: 4, summary: ON });
    await talk(http, "chat-a", 3);
    assert.equal(summaryCalls(model).length, 0, "no batch due yet in the first three turns");

    await talk(http, "chat-a", 1, 4);
    assert.equal(summaryCalls(model).length, 1);
    const sent = tutorCalls(model).at(-1).messages;
    assert.deepEqual(roles(sent), ["system", "system", "human", "ai", "human", "ai", "human"]);
    assert.equal(sent[0].content, TUTOR_SYSTEM_PROMPT, "tutor prompt stays first and unchanged");
    assert.equal(sent[1].content, `${SUMMARY_HEADING}\nSummary 1: student prefers JavaScript`);
    assert.deepEqual(sent.slice(2, 6).map((m) => m.content), ["q2", "Reply to: q2", "q3", "Reply to: q3"]);
    assert.deepEqual(await store.getSummary("chat-a"), { summary: "Summary 1: student prefers JavaScript", summarizedCount: 2 });
    assert.equal((await store.getHistory("chat-a")).length, 8, "storage still keeps every message");
    assert.ok(logger.lines.some((line) => line.startsWith("[memory] conv=chat-a → summarised 2 older messages")));
  });

  test("the summariser input carries the previous summary and the newly dropped messages", async () => {
    const model = dualModel();
    const { http } = buildClient({ model, historyWindow: 4, summary: ON });
    await talk(http, "chat-a", 5);
    const [first, second] = summaryCalls(model).map((call) => call.messages[1].content);
    assert.match(first, /\(none yet\)/);
    assert.match(first, /Student: q1\n\nTutor: Reply to: q1/);
    assert.match(second, /Summary 1: student prefers JavaScript/);
    assert.match(second, /Student: q2/);
    assert.doesNotMatch(second, /Student: q1\b/, "already summarised messages are not sent again");
  });

  test("a failed summary never fails the chat: older messages are sent in full instead", async () => {
    const model = dualModel({ summaryReply: new Error("boom") });
    const { http, store, logger } = buildClient({ model, historyWindow: 4, summary: ON });
    await talk(http, "chat-a", 4);
    const sent = tutorCalls(model).at(-1).messages;
    assert.deepEqual(roles(sent), ["system", "human", "ai", "human", "ai", "human", "ai", "human"]);
    assert.deepEqual(await store.getSummary("chat-a"), { summary: "", summarizedCount: 0 });
    assert.ok(logger.lines.some((line) => /summary failed \(Error\).*falling back: 2 older messages sent in full/.test(line)));
  });

  test("an empty summary counts as a failed summary", async () => {
    const model = dualModel({ summaryReply: "   " });
    const { http, store } = buildClient({ model, historyWindow: 4, summary: ON });
    await talk(http, "chat-a", 4);
    assert.equal((await store.getSummary("chat-a")).summarizedCount, 0);
  });

  test("a failed tutor call commits neither the turn nor the new summary", async () => {
    const good = dualModel();
    await talk(buildClient({ model: good, historyWindow: 4, summary: ON }).http, "chat-a", 3);

    const failing = dualModel({ tutorReply: new Error("down") });
    const { http, store } = buildClient({ model: failing, historyWindow: 4, summary: ON });
    const res = await chat(http, "chat-a", "q4");
    assert.equal(res.status, 502);
    assert.equal(summaryCalls(failing).length, 1, "the summary was computed");
    assert.deepEqual(await store.getSummary("chat-a"), { summary: "", summarizedCount: 0 }, "…but not committed");
    assert.equal((await store.getHistory("chat-a")).length, 6);
  });

  test("deleting a conversation deletes its summary too", async () => {
    const model = dualModel();
    const { http, store } = buildClient({ model, historyWindow: 4, summary: ON });
    await talk(http, "chat-a", 4);
    assert.equal((await http.delete("/api/tutor/conversations/chat-a")).status, 204);
    assert.deepEqual(await store.getSummary("chat-a"), { summary: "", summarizedCount: 0 });
  });

  test("summaries are kept per conversation", async () => {
    const model = dualModel();
    const { http, store } = buildClient({ model, historyWindow: 4, summary: ON });
    await talk(http, "chat-a", 4);
    await talk(http, "chat-b", 2);
    assert.equal((await store.getSummary("chat-a")).summarizedCount, 2);
    assert.equal((await store.getSummary("chat-b")).summarizedCount, 0);
  });

  test("summary off: no summariser calls, the plain window", async () => {
    const model = dualModel();
    const { http } = buildClient({ model, historyWindow: 4, summary: { enabled: false, minBatch: 2 } });
    await talk(http, "chat-a", 5);
    assert.equal(summaryCalls(model).length, 0);
    assert.deepEqual(roles(tutorCalls(model).at(-1).messages), ["system", "human", "ai", "human", "ai", "human"]);
  });

  test("the brief's baseline (window 0, summary off) sends the full history and one system message", async () => {
    const model = dualModel();
    const { http } = buildClient({ model, historyWindow: 0, summary: { enabled: false, minBatch: 4 } });
    await talk(http, "chat-a", 7);
    const sent = tutorCalls(model).at(-1).messages;
    assert.equal(sent.filter((m) => m.type === "system").length, 1);
    assert.equal(sent.length, 1 + 12 + 1);
  });

  test("trace shows the summary and the token line says summary yes", async () => {
    const model = dualModel({ usage: fakeUsage({ input: 300, output: 90 }) });
    const { http, logger } = buildClient({ model, historyWindow: 4, summary: ON });
    await talk(http, "chat-a", 4);
    const trace = logger.lines.filter((line) => line.startsWith("[trace]")).at(-1);
    assert.match(trace, /\[summary\] "Summary 1: student prefers JavaScript" \(covers 2 earlier messages\)/);
    assert.doesNotMatch(trace, /not sent \(window/);
    const tokens = logger.lines.filter((line) => line.startsWith("[tokens]")).at(-1);
    assert.match(tokens, /in 300 · out 90 · cached 0 · total 390 · window 4\/6 msgs · summary yes/);
    assert.ok(logger.lines.some((line) => /summarised 2 older messages · summary 5 words · in 300 · out 90/.test(line)));
  });

  test("the summary is stored on the Conversation document and survives a restart", async () => {
    await talk(buildClient({ model: dualModel(), historyWindow: 4, summary: ON }).http, "chat-a", 4);

    const model = dualModel();
    const restarted = buildClient({ model, historyWindow: 4, summary: ON });
    assert.equal((await chat(restarted.http, "chat-a", "q5")).status, 200);
    const sent = tutorCalls(model)[0].messages;
    assert.equal(sent[1].content, `${SUMMARY_HEADING}\nSummary 1: student prefers JavaScript`, "read back from MongoDB");
    assert.ok(!sent.some((m) => m.content === "q1"), "the summarised turn is not sent again");
  });

  test("a summary save failure never fails a turn that was already saved", async () => {
    const real = createConversationStore();
    await talk(buildClient({ model: dualModel(), store: real, historyWindow: 4, summary: ON }).http, "chat-a", 3);
    const store = {
      ...real,
      setSummary: async () => {
        throw Object.assign(new Error("connection reset"), { name: "MongoNetworkError" });
      },
    };
    const { http, logger } = buildClient({ model: dualModel(), store, historyWindow: 4, summary: ON });
    const res = await chat(http, "chat-a", "q4");
    assert.equal(res.status, 200, "the reply is stored, so it is shown");
    assert.equal((await store.getHistory("chat-a")).length, 8);
    assert.ok(logger.lines.includes("[memory] conv=chat-a → summary not saved (MongoNetworkError) · turn saved; the next turn summarises again"));
  });

  test("health reports the summary settings", async () => {
    const { http } = buildClient({ historyWindow: 4, summary: ON });
    const body = (await http.get("/api/tutor/health")).body;
    assert.equal(body.summaryEnabled, true);
    assert.equal(body.summaryMinBatch, 2);
  });
});
