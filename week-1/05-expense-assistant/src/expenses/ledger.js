import { expenses as starterExpenses, monthlyBudget as starterBudget } from "../data/expenses.js";
import { EXPENSE_RULES } from "../limits.js";
import { CATEGORIES } from "./categories.js";
import { checkAmount } from "./money.js";

/**
 * Checks a new expense before it is stored. Used both when add_expense
 * proposes a change and again when the change is applied.
 * @returns an error message, or null when the expense is valid
 */
export function checkNewExpense({ category, amount, note }) {
  if (!CATEGORIES.includes(category)) {
    return `category must be one of: ${CATEGORIES.join(", ")}.`;
  }
  const amountError = checkAmount(amount);
  if (amountError) {
    return amountError;
  }
  if (note !== undefined && (typeof note !== "string" || note.length > EXPENSE_RULES.MAX_NOTE_LENGTH)) {
    return `note must be text of at most ${EXPENSE_RULES.MAX_NOTE_LENGTH} characters.`;
  }
  return null;
}

/**
 * The app's expense records for this process: a private, mutable in-memory
 * copy of the starter data. The frozen starter data itself is never touched.
 * Nothing is persisted, so added expenses are gone after a restart.
 *
 * Only application code holds a reference to `add`; no agent tool calls it.
 */
export function createLedger({ expenses = starterExpenses, monthlyBudget = starterBudget } = {}) {
  let records = expenses.map((expense) => Object.freeze({ ...expense }));

  return Object.freeze({
    monthlyBudget,

    /** A frozen snapshot of the current records; callers cannot change the ledger through it. */
    list() {
      return Object.freeze([...records]);
    },

    /** Stores a validated expense and returns the new record. */
    add({ category, amount, note }) {
      const error = checkNewExpense({ category, amount, note });
      if (error) {
        throw new RangeError(error);
      }
      const id = records.reduce((max, expense) => Math.max(max, expense.id), 0) + 1;
      const record = Object.freeze({ id, category, amount, ...(note && { note }) });
      records = [...records, record];
      return record;
    },
  });
}
