import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkPrompt, validateChatRequest } from "../src/routes/validateChatRequest.js";

describe("checkPrompt", () => {
  it("accepts a normal question", () => {
    assert.equal(checkPrompt("Can I enter the library at 9 PM?"), null);
  });

  it("measures the length after trimming", () => {
    assert.equal(checkPrompt(`  ${"a".repeat(10)}  `, 10), null);
    assert.match(checkPrompt("a".repeat(11), 10), /at most 10 characters/);
  });

  for (const [label, value, pattern] of [
    ["undefined", undefined, /is required/],
    ["null", null, /is required/],
    ["a number", 7, /must be a string/],
    ["an array", ["a"], /must be a string/],
    ["an empty string", "", /must not be empty/],
    ["whitespace only", " \t\n", /must not be empty/],
  ]) {
    it(`rejects ${label}`, () => {
      assert.match(checkPrompt(value), pattern);
    });
  }
});

describe("validateChatRequest", () => {
  it("returns the trimmed prompt and drops unknown fields", () => {
    assert.deepEqual(validateChatRequest({ prompt: "  When must I pay fees? ", extra: 1 }), {
      value: { prompt: "When must I pay fees?" },
    });
  });

  for (const body of [undefined, null, "prompt", 42, [], [{ prompt: "x" }]]) {
    it(`rejects a body that is not a JSON object (${JSON.stringify(body)})`, () => {
      assert.deepEqual(validateChatRequest(body), { error: "Request body must be a JSON object." });
    });
  }
});
