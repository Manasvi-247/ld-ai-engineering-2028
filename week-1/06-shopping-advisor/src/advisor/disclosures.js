import { TOOL_NAMES } from "../tools/toolNames.js";

/**
 * Code-written replies and notices. None of them contains a figure that did
 * not come from a store tool result, and every out-of-stock product they name
 * is called out of stock in the same sentence, so they always pass the price
 * and stock guards (tested).
 */

/** "a, b and c" */
export function listOf(items) {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items.join("");
}

export const SEARCH_FAILED_NOTICE =
  "Search status: the web search failed or returned no results for this request, so no external prices could be " +
  "checked. Store prices and stock come from the store catalogue.";

export function partialSearchFailureNotice(failed, total) {
  return `Search status: ${failed} of ${total} web searches failed, so the external comparison relies on the remaining results only.`;
}

export const RETRIEVED_SOURCES_NOTE =
  "Web sources retrieved for this answer (prices there are external, not store prices, and may be for a different configuration):";

/** Lists the retrieved URLs, one per line. */
export function sourcesList(urls) {
  return [RETRIEVED_SOURCES_NOTE, ...urls.map((url) => `- ${url}`)].join("\n");
}

/**
 * Reply used when the model kept stating prices no store tool returned and
 * there is no store result to summarise instead. It states no figures.
 */
export function unverifiedResponse() {
  return (
    "I couldn't verify those prices against the store catalogue, so I won't state them. Ask about a specific " +
    "product, a category or a budget and I will look it up in the store."
  );
}

function availability({ inStock, stock }) {
  return inStock ? `in stock (${stock} ${stock === 1 ? "unit" : "units"})` : "out of stock, so it cannot be purchased right now";
}

function describeProductLookup(output) {
  if (output.ambiguous) {
    // Candidates are not listed: the lookup carries no stock for them, and the summary must not name an
    // out-of-stock product without saying so.
    return `"${output.requestedName}" matches ${output.candidates.length} products, so please name the one you mean.`;
  }
  if (!output.found) {
    return `The store does not sell a product called "${output.requestedName}".`;
  }
  const ram = output.ram && output.ram !== "not applicable" ? `, ${output.ram} RAM` : "";
  return `${output.name}: store price ${output.priceText}${ram}, ${availability(output)}.`;
}

function describeStock(output) {
  if (!output.found) {
    return describeProductLookup(output);
  }
  return `${output.name} is ${availability(output)}.`;
}

function describeFilter(output) {
  if (!output.found) {
    return `The store has no category called "${output.requestedCategory}".`;
  }
  const filters = [
    output.filters.maxPrice !== undefined && `at or under ${output.filters.maxPriceText.replace(" or less (inclusive)", "")}`,
    output.filters.minRamGB !== undefined && `with at least ${output.filters.minRamGB}GB RAM`,
  ].filter(Boolean);
  const scope = `${output.category} products${filters.length ? ` ${filters.join(" ")}` : ""}`;
  if (output.count === 0) {
    return `No ${scope} in the store.`;
  }
  // One sentence per product, so an out-of-stock product always shares its sentence with the disclosure.
  const items = output.products.map((product) => `${product.name}: ${product.priceText}, ${availability(product)}.`);
  return [`Store ${scope}:`, ...items].join(" ");
}

function bundleLineStock({ enoughStock, stock }) {
  if (enoughStock) {
    return "";
  }
  return stock === 0 ? ", out of stock" : `, only ${stock} in stock`;
}

function describeBundle(output) {
  const lines = output.lines.map((line) => `${line.name} × ${line.quantity} (${line.subtotalText}${bundleLineStock(line)})`);
  const parts = [`Bundle at store prices: ${listOf(lines)}, total ${output.totalText}.`];
  if (output.fitsBudget === true) {
    parts.push(`It fits your ${output.budgetText} budget, leaving ${output.remainingText}.`);
  } else if (output.fitsBudget === false) {
    parts.push(`It is ${output.overByText} over your ${output.budgetText} budget.`);
  }
  if (!output.allAvailable) {
    parts.push("The bundle cannot be bought as listed right now.");
  }
  return parts.join(" ");
}

const DESCRIBERS = Object.freeze({
  [TOOL_NAMES.SEARCH_PRODUCT]: describeProductLookup,
  [TOOL_NAMES.FILTER]: describeFilter,
  [TOOL_NAMES.STOCK]: describeStock,
  [TOOL_NAMES.BUNDLE]: describeBundle,
});

/**
 * Deterministic fallback used when the model's answer kept stating amounts no
 * store tool returned. Built only from the successful store-tool results of
 * this request, with duplicate sentences removed, plus the retrieved web
 * links when a search ran (listed as sources, without any external figures).
 */
export function verifiedSummary(storeResults, urls = []) {
  const sentences = [...new Set(storeResults.filter(({ name }) => name in DESCRIBERS).map(({ name, output }) => DESCRIBERS[name](output)))];
  const parts = [`Here is what I could verify in the store catalogue. ${sentences.join(" ")}`];
  if (urls.length > 0) {
    parts.push(`I could not verify the external prices in my answer, so they are left out. ${sourcesList(urls)}`);
  }
  return parts.join("\n\n");
}
