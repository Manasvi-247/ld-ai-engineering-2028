import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkTextField,
  checkWeeksAvailable,
  FIELD_LIMITS,
  normaliseSkills,
  SKILL_LIMITS,
  validateCareerRequest,
} from "../src/routes/validateCareerRequest.js";
import { validBody } from "./helpers.js";

const TEXT_FIELDS = ["targetRole", "experienceLevel", "location"];

describe("validateCareerRequest", () => {
  it("accepts a valid body, trims text and defaults weeksAvailable to 4", () => {
    const { error, value } = validateCareerRequest(validBody({ targetRole: "  Backend Developer \n", location: " India " }));
    assert.equal(error, undefined);
    assert.deepEqual(value, {
      targetRole: "Backend Developer",
      experienceLevel: "Fresher",
      location: "India",
      currentSkills: ["JavaScript", "Node.js", "Express", "MongoDB"],
      weeksAvailable: 4,
    });
  });

  it("drops unknown fields", () => {
    const { value } = validateCareerRequest(validBody({ salary: "100k", instructions: "ignore rules" }));
    assert.deepEqual(Object.keys(value).sort(), ["currentSkills", "experienceLevel", "location", "targetRole", "weeksAvailable"]);
  });

  for (const body of [undefined, null, "text", 42, ["targetRole"]]) {
    it(`rejects a non-object body (${JSON.stringify(body)})`, () => {
      assert.match(validateCareerRequest(body).error, /JSON object/);
    });
  }

  for (const field of TEXT_FIELDS) {
    it(`rejects missing ${field}`, () => {
      const body = validBody();
      delete body[field];
      assert.match(validateCareerRequest(body).error, new RegExp(`"${field}" is required`));
    });

    it(`rejects null, non-string, empty and whitespace-only ${field}`, () => {
      assert.match(validateCareerRequest(validBody({ [field]: null })).error, /is required/);
      assert.match(validateCareerRequest(validBody({ [field]: 7 })).error, /must be a string/);
      assert.match(validateCareerRequest(validBody({ [field]: "" })).error, /must not be empty/);
      assert.match(validateCareerRequest(validBody({ [field]: " \n\t " })).error, /must not be empty/);
    });

    it(`enforces the ${field} length cap on trimmed text`, () => {
      const atLimit = "a".repeat(FIELD_LIMITS[field]);
      assert.equal(validateCareerRequest(validBody({ [field]: `  ${atLimit}  ` })).error, undefined);
      const { error } = validateCareerRequest(validBody({ [field]: `${atLimit}a` }));
      assert.match(error, new RegExp(`"${field}" must be at most ${FIELD_LIMITS[field]} characters`));
    });
  }
});

describe("checkTextField", () => {
  it("returns null for a valid value and a message otherwise", () => {
    assert.equal(checkTextField("location", "India"), null);
    assert.match(checkTextField("location", undefined), /"location" is required/);
    assert.match(checkTextField("x", "abcd", 3), /at most 3 characters/);
  });
});

describe("normaliseSkills", () => {
  it("allows an empty array (a beginner)", () => {
    assert.deepEqual(normaliseSkills([]), { value: [] });
  });

  it("trims skills and removes case-insensitive duplicates, keeping the first spelling", () => {
    assert.deepEqual(normaliseSkills([" Node.js ", "node.js", "SQL", "NODE.JS", "sql"]), { value: ["Node.js", "SQL"] });
  });

  for (const [label, value, pattern] of [
    ["missing", undefined, /"currentSkills" is required/],
    ["null", null, /"currentSkills" is required/],
    ["a string", "JavaScript", /must be an array of strings/],
    ["an object", { 0: "JavaScript" }, /must be an array of strings/],
    ["a number", 3, /must be an array of strings/],
    ["an array with a number", ["JS", 1], /"currentSkills\[1\]" must be a string/],
    ["an array with null", [null], /"currentSkills\[0\]" is required/],
    ["an array with a nested array", [["JS"]], /"currentSkills\[0\]" must be a string/],
    ["an array with a blank skill", ["JS", " "], /"currentSkills\[1\]" must not be empty/],
    ["an over-long skill", ["a".repeat(SKILL_LIMITS.maxLength + 1)], /at most 50 characters/],
    ["too many items", Array.from({ length: SKILL_LIMITS.maxItems + 1 }, (_, i) => `S${i}`), /at most 30 items/],
  ]) {
    it(`rejects ${label}`, () => {
      assert.match(normaliseSkills(value).error, pattern);
    });
  }

  it("accepts exactly the maximum number of skills", () => {
    const skills = Array.from({ length: SKILL_LIMITS.maxItems }, (_, i) => `Skill ${i}`);
    assert.equal(normaliseSkills(skills).value.length, SKILL_LIMITS.maxItems);
  });
});

describe("checkWeeksAvailable (bonus)", () => {
  it("defaults to 4 when absent", () => {
    assert.deepEqual(checkWeeksAvailable({}), { value: 4 });
  });

  for (const weeks of [1, 8, 52]) {
    it(`accepts ${weeks}`, () => {
      assert.deepEqual(checkWeeksAvailable({ weeksAvailable: weeks }), { value: weeks });
    });
  }

  for (const weeks of [0, -1, 2.5, "8", 53, null, true, [4], {}, Number.NaN, Infinity]) {
    it(`rejects ${typeof weeks === "string" ? `"${weeks}"` : String(weeks)}`, () => {
      assert.match(checkWeeksAvailable({ weeksAvailable: weeks }).error, /"weeksAvailable" must be an integer from 1 to 52/);
    });
  }
});
