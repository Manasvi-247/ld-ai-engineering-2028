import { normaliseName } from "../catalogue/catalogue.js";
import { PRODUCT_ALIASES } from "../catalogue/productAliases.js";
import { splitSentences, withoutUrls } from "./sentences.js";

/**
 * The stock guard: every sentence of the final answer that names an
 * out-of-stock product must also say it is out of stock. This keeps an
 * unavailable product from being presented as something to buy now, whatever
 * the model wrote.
 *
 * Out-of-stock products come from the catalogue itself (stock 0), not from
 * the tool results, so an answer written without any tool call is checked
 * too. A product is "named" when its full name or one of its aliases appears
 * as whole words ("Dell", "Inspiron", "Dell Inspiron"); links are ignored.
 */

/** Words that disclose a product cannot be bought now. */
export const OUT_OF_STOCK_PATTERN =
  /\bout[\s-]of[\s-]stock\b|\bunavailable\b|\b(?:not|isn't|isn’t|aren't|aren’t)\s+(?:currently\s+)?(?:available|in\s+stock)\b|\b(?:0|zero)\s+units?\b|\bsold\s+out\b/i;

/**
 * The out-of-stock products of a catalogue, each with the normalised terms
 * that name it.
 * @returns [{ name, terms: ["dell inspiron", "dell", "inspiron"] }]
 */
export function outOfStockTerms(products, aliases = PRODUCT_ALIASES) {
  return products
    .filter((product) => product.stock <= 0)
    .map((product) => ({
      name: product.name,
      terms: [...new Set([product.name, ...(aliases[product.name] ?? [])].map(normaliseName))],
    }));
}

function names(sentence, { terms }) {
  const padded = ` ${normaliseName(withoutUrls(sentence))} `;
  return terms.some((term) => padded.includes(` ${term} `));
}

/**
 * @returns { mentioned: [names], violations: [names] }: out-of-stock products
 *   the text names, and those named in at least one sentence without an
 *   out-of-stock indicator
 */
export function checkStockDisclosure(text, outOfStock) {
  const mentioned = new Set();
  const violations = new Set();
  for (const sentence of splitSentences(text)) {
    for (const product of outOfStock) {
      if (!names(sentence, product)) {
        continue;
      }
      mentioned.add(product.name);
      if (!OUT_OF_STOCK_PATTERN.test(sentence)) {
        violations.add(product.name);
      }
    }
  }
  return { mentioned: [...mentioned], violations: [...violations] };
}

/** The code-written correction appended when the model still did not disclose it. */
export function stockCorrection(name) {
  return `Note: ${name} is currently out of stock and cannot be purchased right now.`;
}
