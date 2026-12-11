import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildClient, startDatabase } from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());

function fakeChatLlm(answers) {
  const calls = [];
  return {
    calls,
    async invoke(messages) {
      calls.push(messages);
      const next = answers.shift();
      if (next instanceof Error) throw next;
      return { text: next };
    },
  };
}

describe("POST /api/ai/chat", () => {
  test("answers and keeps history per conversation", async () => {
    const llm = fakeChatLlm(["Hooks let components keep state.", "useEffect runs after render."]);
    const { http } = buildClient({ llm });

    const first = await http.post("/api/ai/chat").send({ prompt: "What are hooks?", conversationId: "c1" });
    const second = await http.post("/api/ai/chat").send({ prompt: "And useEffect?", conversationId: "c1" });

    assert.deepEqual(first.body, { response: "Hooks let components keep state." });
    assert.equal(second.status, 200);
    assert.deepEqual(
      llm.calls[1].map((m) => m.role),
      ["system", "user", "assistant", "user"],
    );
  });

  test("400 for a blank prompt, before any model call", async () => {
    const llm = fakeChatLlm([]);
    const { http } = buildClient({ llm });
    const res = await http.post("/api/ai/chat").send({ prompt: "   " });
    assert.equal(res.status, 400);
    assert.equal(llm.calls.length, 0);
  });

  test("502 for a model failure or an empty answer", async () => {
    const llm = fakeChatLlm([new Error("down"), "  "]);
    const { http } = buildClient({ llm });
    assert.equal((await http.post("/api/ai/chat").send({ prompt: "Hi" })).status, 502);
    assert.equal((await http.post("/api/ai/chat").send({ prompt: "Hi" })).status, 502);
  });
});
