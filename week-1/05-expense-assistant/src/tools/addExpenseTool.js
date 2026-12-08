import { z } from "zod";
import { CATEGORIES, resolveCategory } from "../expenses/categories.js";
import { checkNewExpense } from "../expenses/ledger.js";
import { formatInr } from "../expenses/money.js";
import { EXPENSE_RULES } from "../limits.js";
import { defineTool } from "./defineTool.js";
import { TOOL_NAMES } from "./toolNames.js";

const CATEGORY_LIST = CATEGORIES.join(", ");
const TTL_MINUTES = EXPENSE_RULES.CONFIRMATION_TTL_MS / 60_000;

/**
 * Validates a proposed expense and stores it as a pending change. Never
 * writes to the ledger: only the confirm step in application code can.
 * New categories are not allowed; aliases ("groceries") resolve to a known one.
 *
 * @throws RangeError for an unknown category or an invalid amount or note
 */
export function proposeExpense(pendingChanges, { category, amount, note }) {
  const match = resolveCategory(category);
  if (!match.found) {
    throw new RangeError(`"${match.requested}" is not a recorded category. Use one of: ${CATEGORY_LIST}.`);
  }
  const change = { category: match.category, amount, ...(note?.trim() && { note: note.trim() }) };
  const error = checkNewExpense(change);
  if (error) {
    throw new RangeError(error);
  }
  const { id } = pendingChanges.propose(change);
  return { confirmationId: id, ...change };
}

export function toPendingOutput({ confirmationId, category, amount, note }) {
  return {
    pending: true,
    confirmationId,
    category,
    amount,
    amountText: formatInr(amount),
    ...(note && { note }),
    summary:
      `Proposed: add ${formatInr(amount)} to ${category}. Nothing has been saved yet. The expense is added only ` +
      `if the user confirms it through the app within ${TTL_MINUTES} minutes.`,
  };
}

/**
 * Bonus tool: add_expense. Its schema keeps the model honest about types; the
 * amount, category and note rules are checked in code (see checkNewExpense),
 * so a bad value comes back as a clear `{ "error" }` result.
 */
export function createAddExpenseTool({ pendingChanges, logger, now }) {
  return defineTool({
    logger,
    now,
    name: TOOL_NAMES.ADD,
    description:
      "Proposes a new expense for the user to confirm. It does NOT save anything: it returns a pending change " +
      "with a confirmation id, and the expense is added only when the user confirms it through the app. Use it " +
      `only when the user explicitly asks to add or record an expense. Categories: ${CATEGORY_LIST} (no new ` +
      `categories). The amount must be positive, in INR, at most ${formatInr(EXPENSE_RULES.MAX_AMOUNT)} and have ` +
      "at most 2 decimal places.",
    schema: z.object({
      category: z.string().describe(`Category of the new expense, one of: ${CATEGORY_LIST} (aliases such as groceries are accepted).`),
      amount: z.number().positive().describe("Amount in INR, e.g. 500. Positive, at most 2 decimal places."),
      note: z
        .string()
        .optional()
        .describe(`Optional short description of the expense, at most ${EXPENSE_RULES.MAX_NOTE_LENGTH} characters.`),
    }),
    run: (args) => proposeExpense(pendingChanges, args),
    toOutput: toPendingOutput,
    summarise: ({ confirmationId, category, amount }) => `pending ${confirmationId}: ${formatInr(amount)} to ${category} (not saved)`,
  });
}
