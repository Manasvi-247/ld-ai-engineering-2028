import { CATEGORIES } from "../expenses/categories.js";
import { EXPENSE_RULES } from "../limits.js";
import { TOOL_NAMES } from "../tools/toolNames.js";

/**
 * Code-written replies. None of them contains a number that did not come
 * from a tool result, so they always pass the numbers guard.
 */

/** "a, b and c" */
export function listOf(items) {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items.join("");
}

/**
 * Reply used when the agent did not consult the records at all, even after a
 * retry. It states no figures, so nothing unverified reaches the user.
 */
export function unverifiedResponse(categories = CATEGORIES) {
  return (
    "I couldn't verify this against your expense records, so I can't give a reliable answer. " +
    "I can answer questions about your total spending, your spending by category " +
    `(${listOf(categories)}), where you spend the most and how much of your monthly budget is left.`
  );
}

function describeBreakdown({ categories, highest, totalSpentText }) {
  if (!highest) {
    return "There are no recorded expenses this month.";
  }
  const parts = categories.map(({ category, amountText }) => `${category} ${amountText}`);
  const top =
    highest.categories.length === 1
      ? `The highest is ${highest.categories[0]} at ${highest.amountText}.`
      : `The highest are ${listOf(highest.categories)} at ${highest.amountText} each.`;
  return `Spending by category: ${parts.join(", ")} (total ${totalSpentText}). ${top}`;
}

function describeTotal({ totalSpentText }) {
  return `Total spent this month: ${totalSpentText}.`;
}

function describeCategory(output) {
  return output.found
    ? `Spent on ${output.category}: ${output.amountText}.`
    : `There is no recorded category called "${output.requestedCategory}".`;
}

function describeBudget({ monthlyBudgetText, totalSpentText, remainingText, withinBudget, overspentByText, proposal }) {
  const status = withinBudget
    ? `Monthly budget: ${monthlyBudgetText}; spent ${totalSpentText}; remaining ${remainingText}.`
    : `Monthly budget: ${monthlyBudgetText}; spent ${totalSpentText}, which is ${overspentByText} over budget.`;
  if (!proposal) {
    return status;
  }
  const extra = proposal.fitsBudget
    ? `An extra ${proposal.amountText} would fit, leaving ${proposal.remainingAfterText}.`
    : `An extra ${proposal.amountText} would exceed the budget by ${proposal.overByText}.`;
  return `${status} ${extra}`;
}

const DESCRIBERS = Object.freeze({
  [TOOL_NAMES.BREAKDOWN]: describeBreakdown,
  [TOOL_NAMES.TOTAL]: describeTotal,
  [TOOL_NAMES.CATEGORY]: describeCategory,
  [TOOL_NAMES.BUDGET]: describeBudget,
});

/**
 * Deterministic fallback used when the model's answer kept stating amounts no
 * tool returned. Built only from the successful read-tool results of this
 * request (the breakdown first, then totals, categories and budget), with
 * duplicate sentences removed.
 */
export function verifiedSummary(results) {
  const order = Object.keys(DESCRIBERS);
  const sentences = results
    .filter(({ name }) => name in DESCRIBERS)
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
    .map(({ name, output }) => DESCRIBERS[name](output));
  const unique = [...new Set(sentences)];
  if (unique.length === 0) {
    return "I could only verify the pending change below.";
  }
  return `Here are the figures I could verify in your expense records. ${unique.join(" ")}`;
}

const TTL_MINUTES = EXPENSE_RULES.CONFIRMATION_TTL_MS / 60_000;

/**
 * Code-written confirmation instructions appended to the answer for every
 * expense add_expense proposed in this request, so the id is always exact and
 * the user is told plainly that nothing has been saved yet, whatever the
 * model wrote.
 */
export function pendingNotices(results) {
  return results
    .filter(({ name, output }) => name === TOOL_NAMES.ADD && output.pending === true)
    .map(
      ({ output }) =>
        `Pending confirmation: add ${output.amountText} to ${output.category}. Nothing has been saved yet. ` +
        `To add it, send {"confirmExpense":"${output.confirmationId}"} within ${TTL_MINUTES} minutes.`,
    );
}
