import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { classifySearchMessage, collectEvidence, finalAnswerText, mergeEvidence } from "../src/advisor/evidence.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { comparisonRun, searchOutput, SOURCE_URLS, storeRun, toolResult } from "./helpers.js";

const searchMessage = (output, options) => toolResult(TOOL_NAMES.WEB_SEARCH, output, options);

describe("classifySearchMessage", () => {
  it("reads the result URLs", () => {
    assert.deepEqual(classifySearchMessage(searchMessage(searchOutput())), { kind: "results", urls: [...SOURCE_URLS], error: null });
  });

  it("treats an error payload or an empty result list as failed", () => {
    assert.deepEqual(classifySearchMessage(searchMessage({ error: "Search service returned HTTP 401." })), {
      kind: "failed",
      urls: [],
      error: "Search service returned HTTP 401.",
    });
    assert.equal(classifySearchMessage(searchMessage({ results: [] })).kind, "failed");
    assert.equal(classifySearchMessage(searchMessage("not json")).kind, "failed");
  });

  it("recognises a call the budget blocked", () => {
    const message = new ToolMessage({ tool_call_id: "x", name: TOOL_NAMES.WEB_SEARCH, content: "limit", artifact: { toolBlocked: true } });
    assert.equal(classifySearchMessage(message).kind, "blocked");
  });

  it("drops result entries without an http(s) URL", () => {
    const output = { results: [{ url: "javascript:alert(1)" }, { url: "https://ok.example.com" }, {}] };
    assert.deepEqual(classifySearchMessage(searchMessage(output)).urls, ["https://ok.example.com"]);
  });
});

describe("collectEvidence", () => {
  it("collects successful store results and search URLs", () => {
    const evidence = collectEvidence(comparisonRun("answer"));
    assert.deepEqual(evidence.storeResults.map(({ name }) => name), ["search_product"]);
    assert.deepEqual(evidence.search, { searches: 1, failed: 0, blocked: 0, urls: [...SOURCE_URLS] });
  });

  it("skips failed store calls and error results, but keeps not-found lookups", () => {
    const messages = [
      toolResult(TOOL_NAMES.FILTER, "Error: invalid arguments", { status: "error" }),
      toolResult(TOOL_NAMES.BUNDLE, { error: "Not in the store catalogue" }),
      toolResult(TOOL_NAMES.SEARCH_PRODUCT, { found: false, requestedName: "iPad" }),
    ];
    assert.deepEqual(collectEvidence(messages).storeResults, [{ name: "search_product", output: { found: false, requestedName: "iPad" } }]);
  });

  it("counts failed and blocked searches and de-duplicates URLs", () => {
    const blocked = new ToolMessage({ tool_call_id: "b", name: TOOL_NAMES.WEB_SEARCH, content: "limit", artifact: { toolBlocked: true } });
    const messages = [searchMessage(searchOutput()), searchMessage(searchOutput([SOURCE_URLS[0]])), searchMessage({ error: "x" }), blocked];
    assert.deepEqual(collectEvidence(messages).search, { searches: 3, failed: 1, blocked: 1, urls: [...SOURCE_URLS] });
  });

  it("ignores tools it does not know", () => {
    assert.deepEqual(collectEvidence([toolResult("other_tool", { price: 1 })]).storeResults, []);
  });
});

describe("mergeEvidence", () => {
  it("adds counts and keeps URLs unique", () => {
    const a = collectEvidence(comparisonRun("a"));
    const b = collectEvidence(storeRun());
    const merged = mergeEvidence(a, mergeEvidence(b, a));
    assert.equal(merged.storeResults.length, 3);
    assert.deepEqual(merged.search, { searches: 2, failed: 0, blocked: 0, urls: [...SOURCE_URLS] });
  });
});

describe("finalAnswerText", () => {
  it("returns the last AI message's text only", () => {
    assert.equal(finalAnswerText(storeRun("  Final.  ")), "Final.");
  });

  it("returns an empty string when the run ends on a tool call or a tool result", () => {
    const run = storeRun();
    assert.equal(finalAnswerText(run.slice(0, 2)), "");
    assert.equal(finalAnswerText(run.slice(0, 3)), "");
    assert.equal(finalAnswerText([new HumanMessage("q")]), "");
    assert.equal(finalAnswerText([]), "");
  });

  it("reads content parts", () => {
    const message = new AIMessage({ content: [{ type: "text", text: "INR " }, { type: "text", text: "90,000" }] });
    assert.equal(finalAnswerText([message]), "INR 90,000");
  });
});
