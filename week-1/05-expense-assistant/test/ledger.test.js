import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { expenses, monthlyBudget } from "../src/data/expenses.js";
import { checkNewExpense, createLedger } from "../src/expenses/ledger.js";

describe("createLedger", () => {
  it("starts as a copy of the starter data", () => {
    const ledger = createLedger();
    assert.deepEqual(ledger.list(), expenses);
    assert.notEqual(ledger.list(), expenses);
    assert.equal(ledger.monthlyBudget, monthlyBudget);
  });

  it("adds a validated expense with the next id, without touching the starter data", () => {
    const before = structuredClone(expenses);
    const ledger = createLedger();
    const record = ledger.add({ category: "food", amount: 500, note: "team lunch" });

    assert.deepEqual(record, { id: 11, category: "food", amount: 500, note: "team lunch" });
    assert.equal(ledger.list().length, 11);
    assert.deepEqual(expenses, before);
  });

  it("hands out frozen snapshots, so callers cannot change the records", () => {
    const ledger = createLedger();
    const snapshot = ledger.list();
    assert.throws(() => snapshot.push({ id: 99, category: "food", amount: 1 }), TypeError);
    assert.throws(() => {
      snapshot[0].amount = 1;
    }, TypeError);
    assert.equal(ledger.list().length, 10);
  });

  it("keeps separate state per ledger", () => {
    const a = createLedger();
    const b = createLedger();
    a.add({ category: "travel", amount: 100 });
    assert.equal(a.list().length, 11);
    assert.equal(b.list().length, 10);
  });

  it("refuses invalid expenses", () => {
    const ledger = createLedger();
    assert.throws(() => ledger.add({ category: "rent", amount: 500 }), RangeError);
    assert.throws(() => ledger.add({ category: "food", amount: -1 }), RangeError);
    assert.equal(ledger.list().length, 10);
  });
});

describe("checkNewExpense", () => {
  it("accepts a known category, a valid amount and an optional short note", () => {
    assert.equal(checkNewExpense({ category: "food", amount: 500 }), null);
    assert.equal(checkNewExpense({ category: "utilities", amount: 99.5, note: "power bill" }), null);
  });

  for (const [label, input, pattern] of [
    ["an unknown category", { category: "rent", amount: 500 }, /category must be one of: food, travel/],
    ["an alias (aliases are resolved before this point)", { category: "groceries", amount: 500 }, /category must be one of/],
    ["a zero amount", { category: "food", amount: 0 }, /greater than 0/],
    ["an over-long note", { category: "food", amount: 1, note: "x".repeat(101) }, /at most 100 characters/],
  ]) {
    it(`rejects ${label}`, () => {
      assert.match(checkNewExpense(input), pattern);
    });
  }
});
