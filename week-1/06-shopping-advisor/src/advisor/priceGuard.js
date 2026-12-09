import { normaliseUrl } from "./urlGuard.js";
import { citesAllowedUrl, splitSentences, withoutUrls } from "./sentences.js";

/**
 * The store-price guard: every amount in the final answer must be either
 *
 * 1. a number a store tool (search_product, filter_products, check_stock or
 *    calculate_bundle) returned during this request, or
 * 2. in a sentence that cites a link the web search returned in this request
 *    (an external price, attributed to its source).
 *
 * This is how "JavaScript calculates, the model explains" and "store prices
 * are kept apart from external prices" are checked in code rather than only
 * asked for in the prompt.
 *
 * What counts as an amount:
 * - a number with a currency mark before or after it: INR, Rs, Rs., ₹, rupee(s)
 * - any other number of 100 or more, with or without digit grouping
 *   ("55000", "55,000"), except a year (1990–2099 with no grouping) and a
 *   number followed by a unit ("512 GB", "144 Hz", "250 nits")
 * - a percentage ("10%", "10 percent")
 * Small plain numbers ("16GB", "3 units") are ignored.
 */

const AMOUNT_PATTERN =
  /(?<prefix>(?:INR|Rs\.?|₹)\s?)?(?<!\w|,|\d\.)(?<number>\d(?:[\d,]*\d)?(?:\.\d+)?)(?!\w)(?<suffix>\s?(?:%|percent\b|INR\b|rupees?\b))?/giu;

/** Smallest plain number (no currency mark) treated as an amount. */
const PLAIN_AMOUNT_MIN = 100;

const YEAR_PATTERN = /^(?:199\d|20\d\d)$/;

/** A unit right after a plain number means it is a specification, not money. */
const UNIT_AFTER = /^\s?(?:GB|TB|MB|GHz|MHz|Hz|nits?|mAh|Wh|W|mm|cm|kg|g|inch(?:es)?|units?|pieces?|cores?|threads?|fps|ms|dpi|keys?|hours?|hrs?|days?|months?|years?)\b/i;

const toPaise = (amount) => Math.round(amount * 100);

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
      continue;
    }
    if (prefix || suffix) {
      amounts.push({ text: match[0].trim(), value, kind: "money" });
      continue;
    }
    const after = text.slice(match.index + match[0].length);
    const isSpecification = YEAR_PATTERN.test(number) || UNIT_AFTER.test(after);
    if (value >= PLAIN_AMOUNT_MIN && !isSpecification) {
      amounts.push({ text: match[0].trim(), value, kind: "money" });
    }
  }
  return amounts;
}

/**
 * Collects what the store tools returned: every number anywhere in the
 * outputs (as whole paise, for exact comparison) and the ready-made amount
 * texts ("INR 55,000") in order, without duplicates, for the retry
 * instruction.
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
      for (const label of value.match(/INR [\d,]+(?:\.\d+)?/g) ?? []) {
        labels.add(label);
      }
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(visit);
    }
  }

  outputs.forEach(visit);
  return { values, labels: [...labels] };
}

/**
 * Checks the answer's amounts sentence by sentence.
 * @param backed       collectBackedAmounts(...) of this request's store results
 * @param retrievedUrls URLs the web search returned in this request
 * @returns { amounts, verified, external, unbacked }: every amount found, those
 *   a store tool returned, those in a sentence citing a retrieved link, and the rest
 */
export function checkPrices(text, backed, retrievedUrls = []) {
  const allowed = new Set(retrievedUrls.map(normaliseUrl));
  const result = { amounts: [], verified: [], external: [], unbacked: [] };

  for (const sentence of splitSentences(text)) {
    const linked = citesAllowedUrl(sentence, allowed);
    for (const amount of extractAmounts(withoutUrls(sentence))) {
      result.amounts.push(amount);
      if (amount.kind === "money" && backed.values.has(toPaise(amount.value))) {
        result.verified.push(amount);
      } else if (linked) {
        result.external.push(amount);
      } else {
        result.unbacked.push(amount);
      }
    }
  }
  return result;
}
