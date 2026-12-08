import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { expenses } from "../src/data/expenses.js";
import { CATEGORY_ALIASES } from "../src/expenses/categoryAliases.js";
import { buildCategoryIndex, CATEGORIES, createCategoryResolver, normaliseCategory, resolveCategory } from "../src/expenses/categories.js";

describe("CATEGORIES", () => {
  it("are exactly the categories of the starter data", () => {
    assert.deepEqual([...new Set(expenses.map(({ category }) => category))].sort(), [...CATEGORIES].sort());
  });
});

describe("normaliseCategory", () => {
  it("lower-cases and collapses spaces and punctuation", () => {
    assert.equal(normaliseCategory("  FOOD "), "food");
    assert.equal(normaliseCategory("Eating-Out"), "eating out");
    assert.equal(normaliseCategory("\tdining   out\n"), "dining out");
  });
});

describe("resolveCategory", () => {
  it("finds every category by its own name, ignoring case and spaces", () => {
    for (const category of CATEGORIES) {
      assert.deepEqual(resolveCategory(` ${category.toUpperCase()} `), { found: true, category, matchedBy: "category", requested: category.toUpperCase() });
    }
  });

  const aliasCases = [
    ["groceries", "food"],
    ["Grocery", "food"],
    ["dining", "food"],
    ["restaurant", "food"],
    ["Eating Out", "food"],
    ["movies", "entertainment"],
    ["streaming", "entertainment"],
    ["bills", "utilities"],
    ["electricity", "utilities"],
    ["utility", "utilities"],
    ["transport", "travel"],
    ["commute", "travel"],
    ["clothes", "shopping"],
  ];

  for (const [input, category] of aliasCases) {
    it(`maps "${input}" to ${category}`, () => {
      const result = resolveCategory(input);
      assert.equal(result.found, true);
      assert.equal(result.category, category);
      assert.equal(result.matchedBy, "alias");
    });
  }

  for (const input of ["rent", "Rent", "housing", "insurance", "", "   ", "food and travel", "groceries!!x"]) {
    it(`returns not found for ${JSON.stringify(input)}`, () => {
      assert.deepEqual(resolveCategory(input), { found: false, requested: input.trim() });
    });
  }

  it("rejects a non-string category", () => {
    assert.throws(() => resolveCategory(42), TypeError);
  });
});

describe("category aliases", () => {
  it("only point at known categories and never map one word to two categories", () => {
    const seen = new Map();
    for (const [category, words] of Object.entries(CATEGORY_ALIASES)) {
      assert.ok(CATEGORIES.includes(category), category);
      for (const word of words) {
        const key = normaliseCategory(word);
        assert.ok(!seen.has(key), `"${word}" used twice`);
        assert.ok(!CATEGORIES.includes(key) || key === category, `"${word}" shadows the category "${key}"`);
        seen.set(key, category);
      }
    }
  });

  it("fail fast on an alias for an unknown category", () => {
    assert.throws(() => buildCategoryIndex(["food"], { rent: ["housing"] }), /unknown category "rent"/);
  });

  it("fail fast on an alias shared by two categories", () => {
    assert.throws(() => buildCategoryIndex(["food", "travel"], { food: ["trip"], travel: ["trip"] }), /ambiguous/);
  });

  it("can be replaced, so matching follows the data", () => {
    const resolve = createCategoryResolver({ categories: ["rent"], aliases: { rent: ["housing"] } });
    assert.equal(resolve("housing").category, "rent");
    assert.equal(resolve("food").found, false);
  });
});
