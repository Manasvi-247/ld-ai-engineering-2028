import { CATEGORIES, resolveCategory as defaultResolveCategory } from "./categories.js";
import { checkAmount, subtractAmounts, sumAmounts } from "./money.js";

/**
 * The business functions behind the tools: plain, deterministic JavaScript
 * (filter / reduce) over an expense list. No AI involved, and none of them
 * changes its input. The same data always gives the same numbers.
 */

/** Total of every expense. */
export function getTotalExpenses(expenses) {
  return {
    totalSpent: sumAmounts(expenses.map((expense) => expense.amount)),
    expenseCount: expenses.length,
  };
}

/**
 * Total for one category. The category is matched by name or alias; a
 * category the app does not know is reported as not found, never as INR 0.
 * A known category with no expenses yet is found, with amount 0.
 *
 * @returns { found: true, category, matchedBy, requested, amount, expenseCount }
 *        | { found: false, requested, knownCategories }
 */
export function getCategoryExpenses(expenses, category, { resolveCategory = defaultResolveCategory, categories = CATEGORIES } = {}) {
  const match = resolveCategory(category);
  if (!match.found) {
    return { found: false, requested: match.requested, knownCategories: [...categories] };
  }
  const inCategory = expenses.filter((expense) => expense.category === match.category);
  return {
    found: true,
    category: match.category,
    matchedBy: match.matchedBy,
    requested: match.requested,
    amount: sumAmounts(inCategory.map((expense) => expense.amount)),
    expenseCount: inCategory.length,
  };
}

/**
 * Spending grouped by category (amounts summed, not records counted), sorted
 * from highest to lowest; ties are ordered by category name so the order is
 * stable. `highest` lists every category that shares the top amount, or is
 * null when there are no expenses.
 */
export function getExpenseBreakdown(expenses) {
  const totals = expenses.reduce((byCategory, { category, amount }) => {
    byCategory.set(category, [...(byCategory.get(category) ?? []), amount]);
    return byCategory;
  }, new Map());

  const categories = [...totals]
    .map(([category, amounts]) => ({ category, amount: sumAmounts(amounts), expenseCount: amounts.length }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));

  const top = categories[0];
  const highest = top
    ? { categories: categories.filter(({ amount }) => amount === top.amount).map(({ category }) => category), amount: top.amount }
    : null;

  return { categories, highest, totalSpent: getTotalExpenses(expenses).totalSpent };
}

/**
 * Budget, spending and remaining balance. With a proposed extra amount, also
 * whether it fits and by how much it would go over.
 *
 * `remaining` never goes below 0; when spending is already over budget,
 * `overspentBy` says by how much.
 *
 * @throws RangeError when proposedAmount is given but is not a valid amount
 */
export function getBudgetStatus(expenses, monthlyBudget, { proposedAmount } = {}) {
  const { totalSpent } = getTotalExpenses(expenses);
  const balance = subtractAmounts(monthlyBudget, totalSpent);
  const status = {
    monthlyBudget,
    totalSpent,
    remaining: Math.max(0, balance),
    overspentBy: Math.max(0, -balance),
    withinBudget: balance >= 0,
  };
  if (proposedAmount === undefined) {
    return status;
  }

  const error = checkAmount(proposedAmount, "proposedAmount");
  if (error) {
    throw new RangeError(error);
  }
  const balanceAfter = subtractAmounts(balance, proposedAmount);
  return {
    ...status,
    proposal: {
      amount: proposedAmount,
      fitsBudget: balanceAfter >= 0,
      remainingAfter: Math.max(0, balanceAfter),
      overBy: Math.max(0, -balanceAfter),
    },
  };
}
