import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage } from "@langchain/core/messages";
import { extractText } from "../src/utils/extractText.js";

describe("extractText", () => {
  it("reads string content and trims it", () => {
    assert.equal(extractText(new AIMessage("  Score: 7/10  \n")), "Score: 7/10");
  });

  it("joins text parts from array content and skips non-text parts", () => {
    const message = new AIMessage({
      content: [
        { type: "reasoning", reasoning: "hidden thoughts" },
        { type: "text", text: "Score: 3/10\n" },
        { type: "text", text: "Verdict: Incorrect" },
      ],
    });
    assert.equal(extractText(message), "Score: 3/10\nVerdict: Incorrect");
  });

  it("returns an empty string for empty or non-text content", () => {
    assert.equal(extractText(new AIMessage("   ")), "");
    assert.equal(extractText(new AIMessage({ content: [] })), "");
    assert.equal(extractText(new AIMessage({ content: [{ type: "reasoning", reasoning: "x" }] })), "");
  });

  it("returns an empty string for missing or malformed values", () => {
    assert.equal(extractText(undefined), "");
    assert.equal(extractText(null), "");
    assert.equal(extractText({ text: 42 }), "");
  });
});
