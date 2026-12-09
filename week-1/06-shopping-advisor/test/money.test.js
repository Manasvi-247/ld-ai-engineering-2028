import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkBudgetAmount, formatInr } from "../src/catalogue/money.js";

describe("formatInr", () => {
  it("uses Indian digit grouping", () => {
    assert.equal(formatInr(55000), "INR 55,000");
    assert.equal(formatInr(100000), "INR 1,00,000");
    assert.equal(formatInr(1500), "INR 1,500");
    assert.equal(formatInr(0), "INR 0");
  });

  it("shows paise only when there are any", () => {
    assert.equal(formatInr(500.5), "INR 500.50");
  });
});

describe("checkBudgetAmount", () => {
  it("accepts 0 and finite non-negative amounts up to the cap", () => {
    for (const value of [0, 1, 60000, 59999.5, 10_000_000]) {
      assert.equal(checkBudgetAmount(value, "budget"), null, String(value));
    }
  });

  it("names the field in each error", () => {
    assert.equal(checkBudgetAmount("1", "budget"), "budget must be a number.");
    assert.equal(checkBudgetAmount(NaN, "budget"), "budget must be a number.");
    assert.equal(checkBudgetAmount(Infinity, "maxPrice"), "maxPrice must be a finite number.");
    assert.equal(checkBudgetAmount(-1, "maxPrice"), "maxPrice must not be negative.");
    assert.equal(checkBudgetAmount(10_000_001, "budget"), "budget must be at most INR 1,00,00,000.");
  });
});
