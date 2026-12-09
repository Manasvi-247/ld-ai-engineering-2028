import { STORE_RULES } from "../limits.js";

/**
 * Money helpers. Store prices are whole rupees, so totals are plain integer
 * sums; a budget or price cap from the user may have paise and is only
 * compared, never added.
 */

export const CURRENCY = "INR";

const inrNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const inrWithPaise = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Formats an amount the way the tools hand it to the model, with Indian digit
 * grouping: 55000 → "INR 55,000", 100000 → "INR 1,00,000", 500.5 → "INR 500.50".
 */
export function formatInr(amount) {
  const formatter = Number.isInteger(amount) ? inrNumber : inrWithPaise;
  return `${CURRENCY} ${formatter.format(amount)}`;
}

/**
 * Checks a budget or price cap supplied from outside (the model or a client):
 * a finite number from 0 up to the sanity cap. 0 is allowed (it simply
 * matches nothing).
 * @returns an error message, or null when the amount is valid
 */
export function checkBudgetAmount(value, name, max = STORE_RULES.MAX_AMOUNT) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return `${name} must be a number.`;
  }
  if (!Number.isFinite(value)) {
    return `${name} must be a finite number.`;
  }
  if (value < 0) {
    return `${name} must not be negative.`;
  }
  if (value > max) {
    return `${name} must be at most ${formatInr(max)}.`;
  }
  return null;
}
