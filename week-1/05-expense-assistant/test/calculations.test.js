import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { expenses, monthlyBudget } from "../src/data/expenses.js";
import { getBudgetStatus, getCategoryExpenses, getExpenseBreakdown, getTotalExpenses } from "../src/expenses/calculations.js";

/** The reference table from the brief. */
const REFERENCE = Object.freeze({ food: 2200, travel: 1800, shopping: 5500, entertainment: 2200, utilities: 1800 });

describe("starter data", () => {
  it("has the ten expenses and the budget from the brief, unchanged", () => {
    assert.deepEqual(expenses, [
      { id: 1, category: "food", amount: 450 },
      { id: 2, category: "travel", amount: 1200 },
      { id: 3, category: "shopping", amount: 2500 },
      { id: 4, category: "food", amount: 800 },
      { id: 5, category: "entertainment", amount: 1500 },
      { id: 6, category: "travel", amount: 600 },
      { id: 7, category: "food", amount: 950 },
      { id: 8, category: "shopping", amount: 3000 },
      { id: 9, category: "utilities", amount: 1800 },
      { id: 10, category: "entertainment", amount: 700 },
    ]);
    assert.equal(monthlyBudget, 20000);
  });

  it("is frozen, so no code path can change it", () => {
    assert.ok(Object.isFrozen(expenses));
    assert.ok(expenses.every(Object.isFrozen));
    assert.throws(() => expenses.push({ id: 11, category: "food", amount: 1 }), TypeError);
  });
});

describe("getTotalExpenses", () => {
  it("matches the reference total of INR 13,500", () => {
    assert.deepEqual(getTotalExpenses(expenses), { totalSpent: 13500, expenseCount: 10 });
  });

  it("is 0 for no expenses", () => {
    assert.deepEqual(getTotalExpenses([]), { totalSpent: 0, expenseCount: 0 });
  });
});

describe("getCategoryExpenses", () => {
  for (const [category, amount] of Object.entries(REFERENCE)) {
    it(`matches the reference value for ${category}: INR ${amount}`, () => {
      const result = getCategoryExpenses(expenses, category);
      assert.equal(result.found, true);
      assert.equal(result.category, category);
      assert.equal(result.amount, amount);
    });
  }

  it("returns the full result for food", () => {
    assert.deepEqual(getCategoryExpenses(expenses, "food"), {
      found: true,
      category: "food",
      matchedBy: "category",
      requested: "food",
      amount: 2200,
      expenseCount: 3,
    });
  });

  it("resolves an alias to its category", () => {
    const result = getCategoryExpenses(expenses, "Groceries");
    assert.deepEqual([result.category, result.matchedBy, result.amount], ["food", "alias", 2200]);
  });

  it("reports rent as not found, with the known categories, never as INR 0", () => {
    assert.deepEqual(getCategoryExpenses(expenses, "rent"), {
      found: false,
      requested: "rent",
      knownCategories: ["food", "travel", "shopping", "entertainment", "utilities"],
    });
  });

  it("reports a known category with no expenses as found with INR 0", () => {
    assert.deepEqual(getCategoryExpenses([], "food"), { found: true, category: "food", matchedBy: "category", requested: "food", amount: 0, expenseCount: 0 });
  });
});

describe("getExpenseBreakdown", () => {
  it("groups by category (summing amounts, not counting records), highest first", () => {
    const { categories, highest, totalSpent } = getExpenseBreakdown(expenses);
    assert.deepEqual(categories, [
      { category: "shopping", amount: 5500, expenseCount: 2 },
      { category: "entertainment", amount: 2200, expenseCount: 2 },
      { category: "food", amount: 2200, expenseCount: 3 },
      { category: "travel", amount: 1800, expenseCount: 2 },
      { category: "utilities", amount: 1800, expenseCount: 1 },
    ]);
    assert.deepEqual(highest, { categories: ["shopping"], amount: 5500 });
    assert.equal(totalSpent, 13500);
  });

  it("matches every reference value", () => {
    const amounts = Object.fromEntries(getExpenseBreakdown(expenses).categories.map(({ category, amount }) => [category, amount]));
    assert.deepEqual(amounts, REFERENCE);
  });

  it("lists every category that ties for the highest amount", () => {
    const tied = [
      { id: 1, category: "food", amount: 300 },
      { id: 2, category: "travel", amount: 300 },
      { id: 3, category: "shopping", amount: 100 },
    ];
    assert.deepEqual(getExpenseBreakdown(tied).highest, { categories: ["food", "travel"], amount: 300 });
  });

  it("handles no expenses", () => {
    assert.deepEqual(getExpenseBreakdown([]), { categories: [], highest: null, totalSpent: 0 });
  });
});

describe("getBudgetStatus", () => {
  it("matches the reference: INR 20,000 budget, INR 13,500 spent, INR 6,500 remaining", () => {
    assert.deepEqual(getBudgetStatus(expenses, monthlyBudget), {
      monthlyBudget: 20000,
      totalSpent: 13500,
      remaining: 6500,
      overspentBy: 0,
      withinBudget: true,
    });
  });

  it("says another INR 8,000 exceeds the budget by INR 1,500", () => {
    assert.deepEqual(getBudgetStatus(expenses, monthlyBudget, { proposedAmount: 8000 }).proposal, {
      amount: 8000,
      fitsBudget: false,
      remainingAfter: 0,
      overBy: 1500,
    });
  });

  it("says an amount that fits leaves the rest, and the exact balance fits", () => {
    assert.deepEqual(getBudgetStatus(expenses, monthlyBudget, { proposedAmount: 5000 }).proposal, {
      amount: 5000,
      fitsBudget: true,
      remainingAfter: 1500,
      overBy: 0,
    });
    assert.equal(getBudgetStatus(expenses, monthlyBudget, { proposedAmount: 6500 }).proposal.fitsBudget, true);
    assert.equal(getBudgetStatus(expenses, monthlyBudget, { proposedAmount: 6500.01 }).proposal.overBy, 0.01);
  });

  it("reports spending that already exceeds the budget", () => {
    const over = [...expenses, { id: 11, category: "shopping", amount: 7000 }];
    assert.deepEqual(getBudgetStatus(over, monthlyBudget, { proposedAmount: 100 }), {
      monthlyBudget: 20000,
      totalSpent: 20500,
      remaining: 0,
      overspentBy: 500,
      withinBudget: false,
      proposal: { amount: 100, fitsBudget: false, remainingAfter: 0, overBy: 600 },
    });
  });

  it("handles no expenses", () => {
    assert.equal(getBudgetStatus([], monthlyBudget).remaining, 20000);
  });

  for (const value of [0, -8000, Infinity, Number.NaN, "8000", 2_000_000, 1.234]) {
    it(`rejects proposedAmount ${String(value)}`, () => {
      assert.throws(() => getBudgetStatus(expenses, monthlyBudget, { proposedAmount: value }), RangeError);
    });
  }
});

describe("business functions", () => {
  it("never change their input and are deterministic", () => {
    const before = structuredClone(expenses);
    const run = () => [
      getTotalExpenses(expenses),
      getCategoryExpenses(expenses, "food"),
      getExpenseBreakdown(expenses),
      getBudgetStatus(expenses, monthlyBudget, { proposedAmount: 8000 }),
    ];
    assert.deepEqual(run(), run());
    assert.deepEqual(expenses, before);
  });
});
