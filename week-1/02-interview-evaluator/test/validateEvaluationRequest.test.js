import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FIELD_LIMITS,
  validateEvaluationRequest,
} from "../src/routes/validateEvaluationRequest.js";
import { validBody } from "./helpers.js";

const REQUIRED = ["topic", "difficulty", "question", "candidateAnswer"];

describe("validateEvaluationRequest", () => {
  it("accepts a valid body and trims every field", () => {
    const result = validateEvaluationRequest(
      validBody({ topic: "  JavaScript  ", candidateAnswer: "\n answer \t" }),
    );
    assert.equal(result.error, undefined);
    assert.equal(result.value.topic, "JavaScript");
    assert.equal(result.value.candidateAnswer, "answer");
  });

  it("omits referenceAnswer when it is not sent", () => {
    const { value } = validateEvaluationRequest(validBody());
    assert.equal(Object.hasOwn(value, "referenceAnswer"), false);
  });

  it("drops unknown fields", () => {
    const { value } = validateEvaluationRequest(validBody({ score: 10 }));
    assert.equal(Object.hasOwn(value, "score"), false);
  });

  for (const body of [undefined, null, "text", 42, ["topic"]]) {
    it(`rejects a non-object body (${JSON.stringify(body)})`, () => {
      assert.match(validateEvaluationRequest(body).error, /JSON object/);
    });
  }

  for (const field of REQUIRED) {
    it(`rejects missing ${field}`, () => {
      const body = validBody();
      delete body[field];
      assert.match(validateEvaluationRequest(body).error, new RegExp(`"${field}" is required`));
    });

    it(`rejects null ${field}`, () => {
      const { error } = validateEvaluationRequest(validBody({ [field]: null }));
      assert.match(error, new RegExp(`"${field}" is required`));
    });

    it(`rejects non-string ${field}`, () => {
      const { error } = validateEvaluationRequest(validBody({ [field]: 123 }));
      assert.match(error, new RegExp(`"${field}" must be a string`));
    });

    it(`rejects empty ${field}`, () => {
      const { error } = validateEvaluationRequest(validBody({ [field]: "" }));
      assert.match(error, /must not be empty/);
    });

    it(`rejects whitespace-only ${field}`, () => {
      const { error } = validateEvaluationRequest(validBody({ [field]: " \n\t " }));
      assert.match(error, /must not be empty/);
    });

    it(`enforces the ${field} length cap on trimmed text`, () => {
      const atLimit = "a".repeat(FIELD_LIMITS[field]);
      assert.equal(validateEvaluationRequest(validBody({ [field]: `  ${atLimit}  ` })).error, undefined);
      const { error } = validateEvaluationRequest(validBody({ [field]: `${atLimit}a` }));
      assert.match(error, new RegExp(`at most ${FIELD_LIMITS[field]} characters`));
    });
  }

  describe("referenceAnswer (bonus)", () => {
    it("accepts and trims a valid reference answer", () => {
      const { value } = validateEvaluationRequest(validBody({ referenceAnswer: "  ref  " }));
      assert.equal(value.referenceAnswer, "ref");
    });

    for (const [label, referenceAnswer, pattern] of [
      ["empty", "", /must not be empty/],
      ["whitespace-only", "   ", /must not be empty/],
      ["null", null, /is required/],
      ["a number", 7, /must be a string/],
      ["an object", { text: "x" }, /must be a string/],
      ["too long", "a".repeat(FIELD_LIMITS.referenceAnswer + 1), /at most/],
    ]) {
      it(`rejects a reference answer that is ${label}`, () => {
        const { error } = validateEvaluationRequest(validBody({ referenceAnswer }));
        assert.match(error, /"referenceAnswer"/);
        assert.match(error, pattern);
      });
    }
  });
});
