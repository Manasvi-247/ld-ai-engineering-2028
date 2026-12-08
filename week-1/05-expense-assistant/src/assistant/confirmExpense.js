import { getBudgetStatus } from "../expenses/calculations.js";
import { formatInr } from "../expenses/money.js";
import { createRequestId } from "../utils/logger.js";

/** Client-facing reasons a confirmation is refused (sent with HTTP 400). */
export const CONFIRM_ERRORS = Object.freeze({
  unknown: "Unknown or expired confirmation id. Ask the assistant to add the expense again.",
  expired: "This confirmation has expired. Ask the assistant to add the expense again.",
  used: "This confirmation has already been used. The expense was added once and will not be added again.",
});

export const RESET_NOTICE = "Changes are kept in memory only and reset when the server restarts.";

/** The reply after a confirmed expense: every figure computed in code. */
export function confirmationText(record, { monthlyBudget, totalSpent, remaining, withinBudget, overspentBy }) {
  const budget = withinBudget
    ? `Total spent this month is now ${formatInr(totalSpent)} of your ${formatInr(monthlyBudget)} budget, leaving ${formatInr(remaining)}.`
    : `Total spent this month is now ${formatInr(totalSpent)}, which is ${formatInr(overspentBy)} over your ${formatInr(monthlyBudget)} budget.`;
  return `Added ${formatInr(record.amount)} to ${record.category} (expense #${record.id}). ${budget} ${RESET_NOTICE}`;
}

/**
 * Builds `confirmExpense(confirmationId) → { response } | { error }`.
 *
 * This is the only place an expense is written, and it runs in application
 * code, never through the model: the client must send back the id that
 * add_expense returned. The id is single use and expires (see pendingChanges).
 */
export function createExpenseConfirmer({ ledger, pendingChanges, logger, createId = createRequestId }) {
  return function confirmExpense(confirmationId) {
    const id = createId();
    const claim = pendingChanges.take(confirmationId);
    if (!claim.ok) {
      logger.write(id, `confirm ${confirmationId} → refused: ${claim.reason}`);
      return { error: CONFIRM_ERRORS[claim.reason] };
    }

    const record = ledger.add(claim.change);
    const status = getBudgetStatus(ledger.list(), ledger.monthlyBudget);
    logger.write(
      id,
      `confirm ${confirmationId} → added #${record.id}: ${formatInr(record.amount)} to ${record.category} · ` +
        `total ${formatInr(status.totalSpent)} · remaining ${formatInr(status.remaining)}`,
    );
    return { response: confirmationText(record, status) };
  };
}
