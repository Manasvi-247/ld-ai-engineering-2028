import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { TOOL_LIMIT_MESSAGE } from "../src/agent/middleware.js";
import { collectEvidence, finalAnswerText, mergeEvidence } from "../src/assistant/evidence.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { groundedRun, TOTAL_OUTPUT, toolRequest, toolResult, unverifiedRun } from "./helpers.js";

describe("collectEvidence", () => {
  it("collects successful tool results with their tool name", () => {
    assert.deepEqual(collectEvidence(groundedRun()), { calls: 1, results: [{ name: TOOL_NAMES.TOTAL, output: TOTAL_OUTPUT }] });
  });

  it("counts a not-found category as evidence", () => {
    const notFound = toolResult(TOOL_NAMES.CATEGORY, { found: false, requestedCategory: "rent" });
    assert.equal(collectEvidence([notFound]).results.length, 1);
  });

  it("counts rejected, blocked and error results as calls but not as evidence", () => {
    const messages = [
      toolResult(TOOL_NAMES.CATEGORY, "invalid arguments", { status: "error" }),
      toolResult(TOOL_NAMES.TOTAL, TOOL_LIMIT_MESSAGE, { status: "error" }),
      toolResult(TOOL_NAMES.BUDGET, { error: "proposedAmount must be greater than 0." }),
      toolResult(TOOL_NAMES.TOTAL, "not json"),
    ];
    assert.deepEqual(collectEvidence(messages), { calls: 4, results: [] });
  });

  it("ignores messages from other tools and handles empty runs", () => {
    const other = toolResult("other_tool", { totalSpent: 1 });
    assert.deepEqual(collectEvidence([other, ...unverifiedRun()]), { calls: 0, results: [] });
    assert.deepEqual(collectEvidence(undefined), { calls: 0, results: [] });
  });

  it("merges the evidence of two runs", () => {
    const merged = mergeEvidence(collectEvidence(groundedRun()), collectEvidence(groundedRun()));
    assert.equal(merged.calls, 2);
    assert.equal(merged.results.length, 2);
  });
});

describe("finalAnswerText", () => {
  it("returns the last AI message's text", () => {
    assert.equal(finalAnswerText([new HumanMessage("q"), new AIMessage("  You spent INR 13,500. ")]), "You spent INR 13,500.");
  });

  it("returns nothing when the run ends on a tool call or tool result", () => {
    assert.equal(finalAnswerText([toolRequest([TOOL_NAMES.TOTAL])]), "");
    assert.equal(finalAnswerText([toolResult(TOOL_NAMES.TOTAL, TOTAL_OUTPUT)]), "");
    assert.equal(finalAnswerText([]), "");
  });
});
