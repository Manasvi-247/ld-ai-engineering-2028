import { EXPENSE_RULES } from "../limits.js";

/**
 * Money helpers. Amounts are stored as INR numbers with at most two decimals;
 * sums and differences are done in whole paise so that, for example,
 * 0.1 + 0.2 never turns into 0.30000000000000004.
 */

export const CURRENCY = "INR";

const inrNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const inrWithPaise = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function toPaise(amount) {
  return Math.round(amount * 100);
}

export function fromPaise(paise) {
  return paise / 100;
}

/** Exact sum of INR amounts. */
export function sumAmounts(amounts) {
  return fromPaise(amounts.reduce((total, amount) => total + toPaise(amount), 0));
}

/** Exact difference a - b of two INR amounts. */
export function subtractAmounts(a, b) {
  return fromPaise(toPaise(a) - toPaise(b));
}

/**
 * Formats an amount the way the tools hand it to the model, with Indian digit
 * grouping: 13500 → "INR 13,500", 100000 → "INR 1,00,000", 500.5 → "INR 500.50".
 */
export function formatInr(amount) {
  const formatter = Number.isInteger(amount) ? inrNumber : inrWithPaise;
  return `${CURRENCY} ${formatter.format(amount)}`;
}

function hasAtMostTwoDecimals(value) {
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

/**
 * Checks an amount supplied from outside (the model or a client).
 * @returns an error message, or null when the amount is valid
 */
export function checkAmount(value, name = "amount", max = EXPENSE_RULES.MAX_AMOUNT) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return `${name} must be a number.`;
  }
  if (!Number.isFinite(value)) {
    return `${name} must be a finite number.`;
  }
  if (value <= 0) {
    return `${name} must be greater than 0.`;
  }
  if (value > max) {
    return `${name} must be at most ${formatInr(max)}.`;
  }
  if (!hasAtMostTwoDecimals(value)) {
    return `${name} must have at most 2 decimal places.`;
  }
  return null;
}
