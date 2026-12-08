import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkConfirmationId, checkPrompt, validateChatRequest } from "../src/routes/validateChatRequest.js";

describe("checkPrompt", () => {
  it("accepts a normal question", () => {
    assert.equal(checkPrompt("How much did I spend on food?"), null);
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

describe("checkConfirmationId", () => {
  it("accepts a well-formed id", () => {
    assert.equal(checkConfirmationId("exp_1a2b3c4d"), null);
    assert.equal(checkConfirmationId(" exp_1a2b3c4d "), null);
  });

  for (const value of ["", "exp_", "exp_1A2B3C4D", "exp_1a2b3c4d5", "1a2b3c4d", "yes", "exp_zzzzzzzz"]) {
    it(`rejects the malformed id ${JSON.stringify(value)}`, () => {
      assert.match(checkConfirmationId(value), /must be a confirmation id such as "exp_1a2b3c4d"/);
    });
  }

  for (const value of [null, 42, true, ["exp_1a2b3c4d"]]) {
    it(`rejects the non-string ${JSON.stringify(value)}`, () => {
      assert.match(checkConfirmationId(value), /must be a string/);
    });
  }
});

describe("validateChatRequest", () => {
  it("returns the trimmed prompt and drops unknown fields", () => {
    assert.deepEqual(validateChatRequest({ prompt: "  How much is left? ", extra: 1 }), {
      value: { prompt: "How much is left?" },
    });
  });

  it("accepts confirmExpense on its own, without a prompt", () => {
    assert.deepEqual(validateChatRequest({ confirmExpense: " exp_1a2b3c4d " }), { value: { confirmationId: "exp_1a2b3c4d" } });
  });

  it("rejects a body with both prompt and confirmExpense", () => {
    assert.deepEqual(validateChatRequest({ prompt: "add it", confirmExpense: "exp_1a2b3c4d" }), {
      error: 'Send either "prompt" or "confirmExpense", not both.',
    });
  });

  for (const body of [undefined, null, "prompt", 42, [], [{ prompt: "x" }]]) {
    it(`rejects a body that is not a JSON object (${JSON.stringify(body)})`, () => {
      assert.deepEqual(validateChatRequest(body), { error: "Request body must be a JSON object." });
    });
  }
});
