import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { TOOL_LIMIT_MESSAGE } from "../src/agent/middleware.js";
import { unverifiedResponse } from "../src/helpdesk/disclosures.js";
import { finalAnswerText, summariseToolUse } from "../src/helpdesk/evidence.js";
import { TOOL_NAME } from "../src/tools/universityInfoTool.js";
import { groundedRun, lookupRequest, lookupResult, unverifiedRun } from "./helpers.js";

function errorResult(content) {
  return new ToolMessage({ tool_call_id: "x", name: TOOL_NAME, content, status: "error" });
}

describe("summariseToolUse", () => {
  it("counts successful lookups", () => {
    assert.deepEqual(summariseToolUse(groundedRun()), { calls: 1, lookups: 1 });
  });

  it("counts not-found results as evidence", () => {
    const notFound = new ToolMessage({ tool_call_id: "x", name: TOOL_NAME, content: '{"found":false}' });
    assert.deepEqual(summariseToolUse([notFound]), { calls: 1, lookups: 1 });
  });

  it("counts rejected and blocked calls as calls but not as evidence", () => {
    const messages = [errorResult("invalid arguments"), errorResult(TOOL_LIMIT_MESSAGE)];
    assert.deepEqual(summariseToolUse(messages), { calls: 2, lookups: 0 });
  });

  it("ignores messages from other tools and handles empty runs", () => {
    const other = new ToolMessage({ tool_call_id: "x", name: "other_tool", content: "{}" });
    assert.deepEqual(summariseToolUse([other, ...unverifiedRun()]), { calls: 0, lookups: 0 });
    assert.deepEqual(summariseToolUse(undefined), { calls: 0, lookups: 0 });
  });
});

describe("finalAnswerText", () => {
  it("returns the last AI message's text", () => {
    assert.equal(finalAnswerText([new HumanMessage("q"), new AIMessage("  Fees are due December 5. ")]), "Fees are due December 5.");
  });

  it("returns nothing when the run ends on a tool call or tool result", () => {
    assert.equal(finalAnswerText([lookupRequest("fees")]), "");
    assert.equal(finalAnswerText([lookupResult("fees", "F")]), "");
    assert.equal(finalAnswerText([]), "");
  });
});

describe("unverifiedResponse", () => {
  it("names the topics it can answer and makes no university claim", () => {
    assert.equal(
      unverifiedResponse(),
      "I couldn't verify this against the university records, so I can't give a reliable answer. " +
        "I can answer questions about: attendance, examination, fees, library, assignments and scholarship. " +
        "For anything else, please contact the university administration.",
    );
    assert.match(unverifiedResponse(["library"]), /questions about: library\./);
  });
});
