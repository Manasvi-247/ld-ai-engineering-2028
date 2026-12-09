import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { createTrace, SEARCH_LIMIT_MESSAGE, TOOL_LIMIT_MESSAGE, toolBudgetMiddleware, traceMiddleware } from "../src/agent/middleware.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { captureLogger, searchOutput } from "./helpers.js";

const { STOCK, WEB_SEARCH } = TOOL_NAMES;

function trace(overrides = {}) {
  const { logger, lines } = captureLogger();
  let clock = 0;
  return {
    trace: createTrace({ id: "m001", logger, maxToolCalls: 3, maxSearches: 1, now: () => (clock += 250), ...overrides }),
    lines,
  };
}

function toolRequest(state, name = STOCK, args = { productName: "dell" }, id = "c1") {
  return { toolCall: { id, name, args }, runtime: { context: { trace: state } } };
}

const ok = async (request) => new ToolMessage({ tool_call_id: request.toolCall.id, name: request.toolCall.name, content: "ok" });
const search = (state, id) => toolRequest(state, WEB_SEARCH, { query: "ASUS Vivobook price India" }, id);

describe("createTrace", () => {
  it("starts every counter at zero", () => {
    const { trace: state } = trace();
    assert.deepEqual([state.toolCalls, state.searches, state.blockedToolCalls, state.modelCalls, state.startedAt], [0, 0, 0, 0, 250]);
  });
});

describe("toolBudgetMiddleware", () => {
  it("allows one web search, then answers the next with a limit message", async () => {
    const { trace: state } = trace();
    const { wrapToolCall } = toolBudgetMiddleware();

    assert.equal((await wrapToolCall(search(state, "s1"), ok)).content, "ok");
    const blocked = await wrapToolCall(search(state, "s2"), async () => assert.fail("Tavily must not be called"));

    assert.equal(blocked.content, SEARCH_LIMIT_MESSAGE);
    assert.equal(blocked.status, "error");
    assert.equal(blocked.tool_call_id, "s2");
    assert.deepEqual(blocked.artifact, { toolBlocked: true, reason: "limit of 1 web search reached" });
    assert.deepEqual([state.toolCalls, state.searches, state.blockedToolCalls], [1, 1, 1]);
  });

  it("still allows store tools after the search budget is used", async () => {
    const { trace: state } = trace();
    const { wrapToolCall } = toolBudgetMiddleware();
    await wrapToolCall(search(state, "s1"), ok);
    await wrapToolCall(search(state, "s2"), ok);
    assert.equal((await wrapToolCall(toolRequest(state), ok)).content, "ok");
  });

  it("caps all tool calls together", async () => {
    const { trace: state } = trace();
    const { wrapToolCall } = toolBudgetMiddleware();
    for (let i = 0; i < 3; i += 1) {
      await wrapToolCall(toolRequest(state, STOCK, { productName: "dell" }, `c${i}`), ok);
    }
    const blocked = await wrapToolCall(toolRequest(state, STOCK, { productName: "dell" }, "c9"), async () => assert.fail("tool must not run"));
    assert.equal(blocked.content, TOOL_LIMIT_MESSAGE);
    assert.equal(blocked.artifact.reason, "limit of 3 tool calls reached");
    assert.deepEqual([state.toolCalls, state.blockedToolCalls], [3, 1]);
  });
});

describe("traceMiddleware", () => {
  it("logs each model step with its outcome and timing", async () => {
    const { trace: state, lines } = trace();
    const { wrapModelCall } = traceMiddleware();
    const request = { runtime: { context: { trace: state } } };

    await wrapModelCall(request, async () => new AIMessage({ content: "", tool_calls: [{ id: "a", name: STOCK, args: {} }] }));
    await wrapModelCall(request, async () => new AIMessage({ content: "", tool_calls: [{ id: "a", name: STOCK, args: {} }, { id: "b", name: STOCK, args: {} }] }));
    await wrapModelCall(request, async () => new AIMessage("done"));

    assert.equal(state.modelCalls, 3);
    assert.deepEqual(lines, [
      "[agent] m001 step 1 · model thinking…",
      "[agent] m001 step 1 · requested 1 tool call (0.3s)",
      "[agent] m001 step 2 · model thinking…",
      "[agent] m001 step 2 · requested 2 tool calls (0.3s)",
      "[agent] m001 step 3 · model thinking…",
      "[agent] m001 step 3 · final answer written (0.3s)",
    ]);
  });

  it("logs a web search with its query and result count", async () => {
    const { trace: state, lines } = trace();
    const { wrapToolCall } = traceMiddleware();
    const handler = async (request) =>
      new ToolMessage({ tool_call_id: request.toolCall.id, name: WEB_SEARCH, content: JSON.stringify(searchOutput(["https://a.example.com"])) });
    await wrapToolCall(search(state, "s1"), handler);
    assert.deepEqual(lines, ['[tool]  m001 tavily_search {query:"ASUS Vivobook price India"} → 1 result (0.3s)']);
  });

  it("logs a failed web search without details beyond the short error", async () => {
    const { trace: state, lines } = trace();
    const { wrapToolCall } = traceMiddleware();
    const handler = async (request) =>
      new ToolMessage({ tool_call_id: request.toolCall.id, name: WEB_SEARCH, content: JSON.stringify({ error: "Search service returned HTTP 401." }) });
    await wrapToolCall(search(state, "s1"), handler);
    assert.deepEqual(lines, ['[tool]  m001 tavily_search {query:"ASUS Vivobook price India"} → failed: Search service returned HTTP 401. (0.3s)']);
  });

  it("logs a blocked call with the reason", async () => {
    const { trace: state, lines } = trace();
    const { wrapToolCall } = traceMiddleware();
    const handler = async (request) =>
      new ToolMessage({ tool_call_id: request.toolCall.id, name: WEB_SEARCH, content: "x", artifact: { toolBlocked: true, reason: "limit of 2 web searches reached" } });
    await wrapToolCall(search(state, "s1"), handler);
    assert.deepEqual(lines, ['[tool]  m001 tavily_search {query:"ASUS Vivobook price India"} → blocked, limit of 2 web searches reached']);
  });

  it("adds no line for a custom tool, which logs itself", async () => {
    const { trace: state, lines } = trace();
    await traceMiddleware().wrapToolCall(toolRequest(state), ok);
    assert.deepEqual(lines, []);
  });

  it("logs a tool call that fails before reaching the tool and rethrows", async () => {
    const { trace: state, lines } = trace();
    await assert.rejects(
      traceMiddleware().wrapToolCall(toolRequest(state), async () => {
        throw new Error("network down");
      }),
      /network down/,
    );
    assert.deepEqual(lines, ['[tool]  m001 check_stock {productName:"dell"} → rejected: network down']);
  });
});
