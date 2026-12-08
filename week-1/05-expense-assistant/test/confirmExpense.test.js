import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { expenses } from "../src/data/expenses.js";
import { CONFIRM_ERRORS, createExpenseConfirmer } from "../src/assistant/confirmExpense.js";
import { createLedger } from "../src/expenses/ledger.js";
import { createPendingChanges } from "../src/expenses/pendingChanges.js";
import { captureLogger } from "./helpers.js";

function setup() {
  let clock = 0;
  const ledger = createLedger();
  const pendingChanges = createPendingChanges({ ttlMs: 1000, now: () => clock, createId: () => "exp_0000abcd" });
  const { logger, lines } = captureLogger();
  const confirmExpense = createExpenseConfirmer({ ledger, pendingChanges, logger, createId: () => "c001" });
  return { ledger, pendingChanges, confirmExpense, lines, advance: (ms) => (clock += ms) };
}

describe("confirmExpense", () => {
  it("applies a pending change once and reports figures computed in code", () => {
    const { ledger, pendingChanges, confirmExpense, lines } = setup();
    pendingChanges.propose({ category: "food", amount: 500 });

    assert.deepEqual(confirmExpense("exp_0000abcd"), {
      response:
        "Added INR 500 to food (expense #11). Total spent this month is now INR 14,000 of your INR 20,000 budget, " +
        "leaving INR 6,000. Changes are kept in memory only and reset when the server restarts.",
    });
    assert.equal(ledger.list().length, 11);
    assert.deepEqual(lines, ["[write] c001 confirm exp_0000abcd → added #11: INR 500 to food · total INR 14,000 · remaining INR 6,000"]);
  });

  it("refuses to apply the same id twice", () => {
    const { ledger, pendingChanges, confirmExpense } = setup();
    pendingChanges.propose({ category: "food", amount: 500 });
    confirmExpense("exp_0000abcd");
    assert.deepEqual(confirmExpense("exp_0000abcd"), { error: CONFIRM_ERRORS.used });
    assert.equal(ledger.list().length, 11);
  });

  it("refuses an expired id", () => {
    const { ledger, pendingChanges, confirmExpense, advance, lines } = setup();
    pendingChanges.propose({ category: "food", amount: 500 });
    advance(1000);
    assert.deepEqual(confirmExpense("exp_0000abcd"), { error: CONFIRM_ERRORS.expired });
    assert.equal(ledger.list().length, 10);
    assert.deepEqual(lines, ["[write] c001 confirm exp_0000abcd → refused: expired"]);
  });

  it("refuses an unknown id", () => {
    const { ledger, confirmExpense } = setup();
    assert.deepEqual(confirmExpense("exp_ffffffff"), { error: CONFIRM_ERRORS.unknown });
    assert.equal(ledger.list().length, 10);
  });

  it("reports when the new expense takes spending over budget", () => {
    const { pendingChanges, confirmExpense } = setup();
    pendingChanges.propose({ category: "shopping", amount: 7000 });
    assert.match(confirmExpense("exp_0000abcd").response, /now INR 20,500, which is INR 500 over your INR 20,000 budget\./);
  });

  it("never changes the frozen starter data", () => {
    const before = structuredClone(expenses);
    const { pendingChanges, confirmExpense } = setup();
    pendingChanges.propose({ category: "food", amount: 500 });
    confirmExpense("exp_0000abcd");
    assert.deepEqual(expenses, before);
  });
});
