import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkAmounts, collectBackedAmounts, extractAmounts } from "../src/assistant/numbersGuard.js";
import { BUDGET_OUTPUT, TOTAL_OUTPUT } from "./helpers.js";

const texts = (text) => extractAmounts(text).map((amount) => amount.text);
const backed = collectBackedAmounts([TOTAL_OUTPUT, BUDGET_OUTPUT]);

describe("extractAmounts", () => {
  it("finds amounts with a currency mark, in any common format", () => {
    assert.deepEqual(extractAmounts("You spent INR 13,500, ₹2200, Rs. 1,00,000.00, Rs.500 and 450 rupees."), [
      { text: "INR 13,500", value: 13500, kind: "money" },
      { text: "₹2200", value: 2200, kind: "money" },
      { text: "Rs. 1,00,000.00", value: 100000, kind: "money" },
      { text: "Rs.500", value: 500, kind: "money" },
      { text: "450 rupees", value: 450, kind: "money" },
    ]);
  });

  it("treats plain numbers of 100 or more as amounts, with or without grouping", () => {
    assert.deepEqual(texts("Shopping is 5,500 and food is 2200."), ["5,500", "2200"]);
  });

  it("finds small amounts only when they carry a currency mark", () => {
    assert.deepEqual(texts("You have 3 expenses in 5 categories; INR 50 and 75 INR."), ["INR 50", "75 INR"]);
  });

  it("finds percentages", () => {
    assert.deepEqual(extractAmounts("Cut shopping by 10% or 15 percent."), [
      { text: "10%", value: 10, kind: "percent" },
      { text: "15 percent", value: 15, kind: "percent" },
    ]);
  });

  it("ignores digits inside words and ids, and sentence punctuation", () => {
    assert.deepEqual(texts("Confirm exp_1a2b3c4d or a91234 by step 2."), []);
    assert.deepEqual(texts("Remaining: INR 6,500."), ["INR 6,500"]);
  });

  it("returns nothing for text without numbers", () => {
    assert.deepEqual(extractAmounts("Shopping is your highest category."), []);
  });
});

describe("collectBackedAmounts", () => {
  it("collects every number and the ready-made INR texts from tool outputs", () => {
    const { values, labels } = collectBackedAmounts([{ a: 13500, nested: { list: [{ b: 2200.5 }] } }, { text: "INR 6,500" }]);
    assert.deepEqual([...values].sort((x, y) => x - y), [220050, 650000, 1350000]);
    assert.deepEqual(labels, ["INR 6,500"]);
  });

  it("lists each INR text once, in order", () => {
    assert.deepEqual(backed.labels, ["INR 13,500", "INR 20,000", "INR 6,500"]);
  });
});

describe("checkAmounts", () => {
  it("accepts amounts the tools returned, whatever their formatting", () => {
    const { amounts, unbacked } = checkAmounts("You spent INR 13,500 (₹13500) of Rs. 20,000.00, leaving 6500.", backed);
    assert.equal(amounts.length, 4);
    assert.deepEqual(unbacked, []);
  });

  it("rejects amounts no tool returned", () => {
    const { unbacked } = checkAmounts("You spent INR 13,500 and could save INR 2,000.", backed);
    assert.deepEqual(unbacked.map(({ text }) => text), ["INR 2,000"]);
  });

  it("rejects every percentage", () => {
    const { unbacked } = checkAmounts("That is 67.5% of your budget.", backed);
    assert.deepEqual(unbacked.map(({ text }) => text), ["67.5%"]);
  });

  it("passes text with no amounts", () => {
    assert.deepEqual(checkAmounts("Shopping is the highest.", backed), { amounts: [], unbacked: [] });
  });
});
