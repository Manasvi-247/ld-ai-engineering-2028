import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { classifySearchMessage, finalAnswerText, summariseEvidence } from "../src/research/evidence.js";
import { searchFailure, searchRequest, searchResults } from "./helpers.js";

const blocked = () =>
  new ToolMessage({ tool_call_id: "b", name: "tavily_search", status: "error", content: "limit", artifact: { searchBlocked: true } });

describe("classifySearchMessage", () => {
  it("reads result URLs from TavilySearch output", () => {
    const result = classifySearchMessage(searchResults(["https://a.example.com", "https://b.example.com"]));
    assert.deepEqual(result, { kind: "results", urls: ["https://a.example.com", "https://b.example.com"], error: null });
  });

  it("ignores result entries without a valid http(s) URL", () => {
    const message = new ToolMessage({
      tool_call_id: "x",
      name: "tavily_search",
      content: JSON.stringify({ results: [{ url: "javascript:alert(1)" }, { title: "no url" }, { url: "https://ok.example.com" }] }),
    });
    assert.deepEqual(classifySearchMessage(message).urls, ["https://ok.example.com"]);
  });

  it("treats an error payload, empty results or unparsable content as a failed search", () => {
    assert.deepEqual(classifySearchMessage(searchFailure("HTTP 401")), { kind: "failed", urls: [], error: "HTTP 401" });
    const empty = new ToolMessage({ tool_call_id: "x", name: "tavily_search", content: JSON.stringify({ results: [] }) });
    assert.equal(classifySearchMessage(empty).kind, "failed");
    const text = new ToolMessage({ tool_call_id: "x", name: "tavily_search", content: "Error: tool crashed", status: "error" });
    assert.equal(classifySearchMessage(text).kind, "failed");
  });

  it("recognises a search refused by the budget", () => {
    assert.equal(classifySearchMessage(blocked()).kind, "blocked");
  });

  it("reads array content parts", () => {
    const message = new ToolMessage({
      tool_call_id: "x",
      name: "tavily_search",
      content: [{ type: "text", text: JSON.stringify({ results: [{ url: "https://a.example.com" }] }) }],
    });
    assert.deepEqual(classifySearchMessage(message).urls, ["https://a.example.com"]);
  });
});

describe("summariseEvidence", () => {
  it("counts searches, failures and blocks and de-duplicates URLs in order", () => {
    const messages = [
      new HumanMessage("p"),
      searchRequest("a", "b"),
      searchResults(["https://a.example.com", "https://b.example.com"]),
      searchResults(["https://b.example.com", "https://c.example.com"]),
      searchFailure(),
      blocked(),
      new AIMessage("done"),
    ];
    assert.deepEqual(summariseEvidence(messages), {
      searches: 3,
      failedSearches: 1,
      blockedSearches: 1,
      urls: ["https://a.example.com", "https://b.example.com", "https://c.example.com"],
    });
  });

  it("ignores tool messages from other tools", () => {
    const other = new ToolMessage({ tool_call_id: "x", name: "calculator", content: JSON.stringify({ results: [{ url: "https://x.example.com" }] }) });
    assert.deepEqual(summariseEvidence([other]), { searches: 0, failedSearches: 0, blockedSearches: 0, urls: [] });
  });
});

describe("finalAnswerText", () => {
  it("returns the trimmed text of the last AI message", () => {
    assert.equal(finalAnswerText([new HumanMessage("p"), new AIMessage("  answer \n")]), "answer");
  });

  it("joins text parts and skips non-text parts", () => {
    const message = new AIMessage({ content: [{ type: "reasoning", reasoning: "hidden" }, { type: "text", text: "Part 1. " }, { type: "text", text: "Part 2." }] });
    assert.equal(finalAnswerText([message]), "Part 1. Part 2.");
  });

  it("returns an empty string when the run did not end on a text answer", () => {
    assert.equal(finalAnswerText([new HumanMessage("p"), searchRequest("q")]), "");
    assert.equal(finalAnswerText([searchResults(["https://a.example.com"])]), "");
    assert.equal(finalAnswerText([]), "");
    assert.equal(finalAnswerText(undefined), "");
  });
});
