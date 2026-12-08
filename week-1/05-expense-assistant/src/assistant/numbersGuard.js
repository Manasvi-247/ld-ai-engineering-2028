import { toPaise } from "../expenses/money.js";

/**
 * The numbers guard: every amount in the final answer must be a number that a
 * tool returned during this request. This is how "JavaScript calculates, the
 * model explains" is checked in code rather than only asked for in the prompt.
 *
 * What counts as an amount in the answer:
 * - a number with a currency mark before or after it: INR, Rs, Rs., ₹, rupee(s)
 * - any other number of 100 or more, with or without digit grouping
 *   ("13500", "13,500", "1,00,000")
 * - a percentage ("10%", "10 percent"). No tool returns percentages, so a
 *   percentage is always unbacked.
 * Small plain numbers ("3 expenses", "5 categories") are ignored.
 *
 * Formatting differences do not matter: "INR 13,500", "₹13500" and
 * "Rs. 13,500.00" are all 13500. Number words ("fifteen hundred") and
 * shorthand such as "6.5k" are not recognised.
 */

const AMOUNT_PATTERN =
  /(?<prefix>(?:INR|Rs\.?|₹)\s?)?(?<!\w|,|\d\.)(?<number>\d(?:[\d,]*\d)?(?:\.\d+)?)(?!\w)(?<suffix>\s?(?:%|percent\b|INR\b|rupees?\b))?/giu;

/** Smallest plain number (no currency mark) treated as an amount. */
const PLAIN_AMOUNT_MIN = 100;

/**
 * Every amount stated in a text.
 * @returns [{ text, value, kind: "money" | "percent" }] in order of appearance
 */
export function extractAmounts(text) {
  const amounts = [];
  for (const match of text.matchAll(AMOUNT_PATTERN)) {
    const { prefix, number, suffix } = match.groups;
    const value = Number(number.replaceAll(",", ""));
    const suffixWord = suffix?.trim().toLowerCase();
    if (suffixWord === "%" || suffixWord === "percent") {
      amounts.push({ text: match[0].trim(), value, kind: "percent" });
    } else if (prefix || suffix || value >= PLAIN_AMOUNT_MIN) {
      amounts.push({ text: match[0].trim(), value, kind: "money" });
    }
  }
  return amounts;
}

/**
 * Collects what the tools returned: every number anywhere in the outputs
 * (as whole paise, for exact comparison) and the ready-made amount texts
 * ("INR 13,500") in order, without duplicates, for the retry instruction.
 */
export function collectBackedAmounts(outputs) {
  const values = new Set();
  const labels = new Set();

  function visit(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
      values.add(toPaise(value));
    } else if (typeof value === "string") {
      for (const amount of extractAmounts(value)) {
        values.add(toPaise(amount.value));
      }
      if (/^INR [\d,]+(?:\.\d+)?$/.test(value)) {
        labels.add(value);
      }
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(visit);
    }
  }

  outputs.forEach(visit);
  return { values, labels: [...labels] };
}

/**
 * Checks the answer's amounts against the backed values.
 * @returns { amounts, unbacked }: every amount found, and those no tool returned
 */
export function checkAmounts(text, backed) {
  const amounts = extractAmounts(text);
  const unbacked = amounts.filter(({ kind, value }) => kind === "percent" || !backed.values.has(toPaise(value)));
  return { amounts, unbacked };
}
