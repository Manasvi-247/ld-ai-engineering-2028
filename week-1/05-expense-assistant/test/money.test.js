import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkAmount, formatInr, subtractAmounts, sumAmounts } from "../src/expenses/money.js";

describe("formatInr", () => {
  it("uses Indian digit grouping and the INR prefix", () => {
    assert.equal(formatInr(13500), "INR 13,500");
    assert.equal(formatInr(2200), "INR 2,200");
    assert.equal(formatInr(450), "INR 450");
    assert.equal(formatInr(0), "INR 0");
    assert.equal(formatInr(100000), "INR 1,00,000");
    assert.equal(formatInr(1000000), "INR 10,00,000");
  });

  it("shows two decimals only for amounts with paise", () => {
    assert.equal(formatInr(500.5), "INR 500.50");
    assert.equal(formatInr(1234.56), "INR 1,234.56");
  });
});

describe("sumAmounts and subtractAmounts", () => {
  it("are exact for amounts with paise", () => {
    assert.equal(sumAmounts([0.1, 0.2]), 0.3);
    assert.equal(sumAmounts([19.99, 0.01]), 20);
    assert.equal(subtractAmounts(20000, 13500.75), 6499.25);
  });

  it("sum an empty list to 0", () => {
    assert.equal(sumAmounts([]), 0);
  });
});

describe("checkAmount", () => {
  it("accepts positive amounts with at most two decimals, up to the limit", () => {
    for (const value of [1, 500, 0.01, 1234.5, 99.99, 1_000_000]) {
      assert.equal(checkAmount(value), null, String(value));
    }
  });

  for (const [label, value, pattern] of [
    ["zero", 0, /greater than 0/],
    ["a negative amount", -500, /greater than 0/],
    ["NaN", Number.NaN, /must be a number/],
    ["Infinity", Infinity, /finite/],
    ["a string", "500", /must be a number/],
    ["an amount over the limit", 1_000_001, /at most INR 10,00,000/],
    ["three decimals", 5.555, /at most 2 decimal places/],
  ]) {
    it(`rejects ${label}`, () => {
      assert.match(checkAmount(value), pattern);
    });
  }

  it("names the field in the message", () => {
    assert.equal(checkAmount(-1, "proposedAmount"), "proposedAmount must be greater than 0.");
  });
});
