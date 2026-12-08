import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { createTrace, TOOL_LIMIT_MESSAGE, toolBudgetMiddleware, traceMiddleware } from "../src/agent/middleware.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { captureLogger } from "./helpers.js";

const TOOL_NAME = TOOL_NAMES.CATEGORY;

function trace(overrides = {}) {
  const { logger, lines } = captureLogger();
  let clock = 0;
  return { trace: createTrace({ id: "m001", logger, maxToolCalls: 2, now: () => (clock += 250), ...overrides }), lines };
}

function toolRequest(state, category = "food", id = "c1") {
  return { toolCall: { id, name: TOOL_NAME, args: { category } }, runtime: { context: { trace: state } } };
}

describe("createTrace", () => {
  it("starts every counter at zero", () => {
    const { trace: state } = trace();
    assert.equal(state.toolCalls, 0);
    assert.equal(state.blockedToolCalls, 0);
    assert.equal(state.modelCalls, 0);
    assert.equal(state.startedAt, 250);
  });
});

describe("toolBudgetMiddleware", () => {
  it("lets calls through until the budget is used, then answers with a limit message", async () => {
    const { trace: state, lines } = trace();
    const { wrapToolCall } = toolBudgetMiddleware();
    const handler = async (request) => new ToolMessage({ tool_call_id: request.toolCall.id, name: TOOL_NAME, content: "ok" });

    assert.equal((await wrapToolCall(toolRequest(state), handler)).content, "ok");
    assert.equal((await wrapToolCall(toolRequest(state), handler)).content, "ok");
    const blocked = await wrapToolCall(toolRequest(state, "travel", "c3"), async () => assert.fail("tool must not run"));

    assert.equal(blocked.content, TOOL_LIMIT_MESSAGE);
    assert.equal(blocked.status, "error");
    assert.equal(blocked.tool_call_id, "c3");
    assert.deepEqual([state.toolCalls, state.blockedToolCalls], [2, 1]);
    assert.deepEqual(lines, [`[tool]  m001 ${TOOL_NAME} {category:"travel"} → blocked, limit of 2 tool calls reached`]);
  });
});

describe("traceMiddleware", () => {
  it("logs each model step with its outcome and timing", async () => {
    const { trace: state, lines } = trace();
    const { wrapModelCall } = traceMiddleware();
    const request = { runtime: { context: { trace: state } } };

    await wrapModelCall(request, async () => new AIMessage({ content: "", tool_calls: [{ id: "a", name: TOOL_NAME, args: { category: "travel" } }] }));
    await wrapModelCall(request, async () => new AIMessage("done"));

    assert.equal(state.modelCalls, 2);
    assert.deepEqual(lines, [
      "[agent] m001 step 1 · model thinking…",
      "[agent] m001 step 1 · requested 1 tool call (0.3s)",
      "[agent] m001 step 2 · model thinking…",
      "[agent] m001 step 2 · final answer written (0.3s)",
    ]);
  });

  it("logs a tool call that fails before reaching the tool and rethrows", async () => {
    const { trace: state, lines } = trace();
    const { wrapToolCall } = traceMiddleware();
    await assert.rejects(
      wrapToolCall(toolRequest(state), async () => {
        throw new Error("network down");
      }),
      /network down/,
    );
    assert.deepEqual(lines, [`[tool]  m001 ${TOOL_NAME} {category:"food"} → rejected: network down`]);
  });
});
