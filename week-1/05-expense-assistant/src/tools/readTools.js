import { z } from "zod";
import { getBudgetStatus, getCategoryExpenses, getExpenseBreakdown, getTotalExpenses } from "../expenses/calculations.js";
import { CATEGORIES } from "../expenses/categories.js";
import { CURRENCY, formatInr } from "../expenses/money.js";
import { defineTool } from "./defineTool.js";
import { TOOL_NAMES } from "./toolNames.js";

/**
 * The four read-only tools from the brief. Each one is independent, wraps one
 * business function from expenses/calculations.js and reads the ledger's
 * current records on every call. None of them can change the records.
 *
 * Every amount is sent twice: as a number and as ready-made text
 * ("INR 13,500"), so the model can copy figures instead of re-typing them.
 */

const CATEGORY_LIST = CATEGORIES.join(", ");

const NOT_FOUND_MESSAGE =
  "There is no recorded category with this name, so there is no amount for it. Do not guess or estimate; " +
  "tell the user it is not a recorded category.";

/** `{ amount: 2200 }` → `{ amount: 2200, amountText: "INR 2,200" }` for the named fields. */
function withText(values, fields) {
  return Object.fromEntries(
    Object.entries(values).flatMap(([key, value]) =>
      fields.includes(key) ? [[key, value], [`${key}Text`, formatInr(value)]] : [[key, value]],
    ),
  );
}

export function toTotalOutput({ totalSpent, expenseCount }) {
  return { currency: CURRENCY, ...withText({ totalSpent }, ["totalSpent"]), expenseCount };
}

export function toCategoryOutput(result) {
  if (!result.found) {
    return {
      found: false,
      requestedCategory: result.requested,
      message: NOT_FOUND_MESSAGE,
      knownCategories: result.knownCategories,
    };
  }
  return {
    found: true,
    category: result.category,
    ...(result.matchedBy === "alias" && { requestedCategory: result.requested }),
    currency: CURRENCY,
    ...withText({ amount: result.amount }, ["amount"]),
    expenseCount: result.expenseCount,
  };
}

export function toBreakdownOutput({ categories, highest, totalSpent }) {
  return {
    currency: CURRENCY,
    categories: categories.map((entry) => withText(entry, ["amount"])),
    highest: highest && withText(highest, ["amount"]),
    ...withText({ totalSpent }, ["totalSpent"]),
  };
}

export function toBudgetOutput({ monthlyBudget, totalSpent, remaining, overspentBy, withinBudget, proposal }) {
  const output = {
    currency: CURRENCY,
    ...withText({ monthlyBudget, totalSpent, remaining }, ["monthlyBudget", "totalSpent", "remaining"]),
    withinBudget,
    ...(!withinBudget && withText({ overspentBy }, ["overspentBy"])),
  };
  if (proposal) {
    const { amount, fitsBudget, remainingAfter, overBy } = proposal;
    output.proposal = {
      ...withText({ amount }, ["amount"]),
      fitsBudget,
      ...(fitsBudget ? withText({ remainingAfter }, ["remainingAfter"]) : withText({ overBy }, ["overBy"])),
    };
  }
  return output;
}

function describeCategory(result) {
  if (!result.found) {
    return "not found";
  }
  const alias = result.matchedBy === "alias" ? ` (alias "${result.requested}")` : "";
  return `${result.category} ${formatInr(result.amount)}${alias}`;
}

function describeBreakdown({ categories, highest }) {
  if (!highest) {
    return "no expenses";
  }
  return `${categories.length} categories, highest ${highest.categories.join(" + ")} ${formatInr(highest.amount)}`;
}

function describeBudget({ monthlyBudget, remaining, overspentBy, withinBudget, proposal }) {
  const status = withinBudget
    ? `remaining ${formatInr(remaining)} of ${formatInr(monthlyBudget)}`
    : `over budget by ${formatInr(overspentBy)} of ${formatInr(monthlyBudget)}`;
  if (!proposal) {
    return status;
  }
  const extra = proposal.fitsBudget
    ? `fits, leaves ${formatInr(proposal.remainingAfter)}`
    : `over by ${formatInr(proposal.overBy)}`;
  return `${status} · +${formatInr(proposal.amount)} ${extra}`;
}

/** Creates the four read-only tools over a ledger. */
export function createReadTools({ ledger, logger, now }) {
  const shared = { logger, now };

  const totalTool = defineTool({
    ...shared,
    name: TOOL_NAMES.TOTAL,
    description:
      "Returns the total amount spent this month across all recorded expenses, in INR, with the number of " +
      "expenses. Use it for questions about overall spending. Takes no arguments.",
    schema: z.object({}),
    run: () => getTotalExpenses(ledger.list()),
    toOutput: toTotalOutput,
    summarise: ({ totalSpent, expenseCount }) => `${formatInr(totalSpent)} across ${expenseCount} expenses`,
  });

  const categoryTool = defineTool({
    ...shared,
    name: TOOL_NAMES.CATEGORY,
    description:
      "Returns the amount spent this month in one expense category, in INR. Use it when the user asks about a " +
      `specific category. Recorded categories: ${CATEGORY_LIST}; common words such as groceries, bills or ` +
      "commute are matched to them. Returns found: false when there is no recorded category, which means there " +
      "is no amount to report. Call it once per category.",
    schema: z.object({
      category: z
        .string()
        .describe(`The category the user asked about, in a word or two, e.g. "food" or "groceries". Prefer one of: ${CATEGORY_LIST}.`),
    }),
    run: ({ category }) => getCategoryExpenses(ledger.list(), category),
    toOutput: toCategoryOutput,
    summarise: describeCategory,
  });

  const breakdownTool = defineTool({
    ...shared,
    name: TOOL_NAMES.BREAKDOWN,
    description:
      "Returns this month's spending grouped by category, sorted from highest to lowest, with the highest " +
      "category and the total, in INR. Use it to find where most money goes, to compare categories, or before " +
      "suggesting how to reduce expenses. Takes no arguments.",
    schema: z.object({}),
    run: () => getExpenseBreakdown(ledger.list()),
    toOutput: toBreakdownOutput,
    summarise: describeBreakdown,
  });

  const budgetTool = defineTool({
    ...shared,
    name: TOOL_NAMES.BUDGET,
    description:
      "Returns the monthly budget, the total spent and the remaining balance, in INR. Use it for questions about " +
      "the budget or what is left. When the user asks whether they can afford or spend an extra amount, pass it " +
      "as proposedAmount: the result then says whether it fits, what would remain, or by how much it would go over.",
    schema: z.object({
      proposedAmount: z
        .number()
        .positive()
        .optional()
        .describe("Optional extra amount in INR the user is thinking of spending, e.g. 8000. Omit it for a plain budget check."),
    }),
    run: ({ proposedAmount }) => getBudgetStatus(ledger.list(), ledger.monthlyBudget, { proposedAmount }),
    toOutput: toBudgetOutput,
    summarise: describeBudget,
  });

  return [totalTool, categoryTool, breakdownTool, budgetTool];
}
