import { STORE_RULES } from "../limits.js";
import { describeProduct, findProduct as defaultFindProduct } from "./catalogue.js";
import { checkBudgetAmount } from "./money.js";

/**
 * Bonus business function: the combined price of several products.
 * Totals are integer sums of the catalogue's whole-rupee prices, done here in
 * JavaScript; the model only reports them.
 */

function checkQuantity(quantity, name) {
  const { MAX_QUANTITY } = STORE_RULES;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new RangeError(`quantity for "${name}" must be a whole number from 1 to ${MAX_QUANTITY}.`);
  }
}

function describeProblem(match) {
  return match.ambiguous ? `"${match.requested}" (matches ${match.candidates.join(", ")})` : `"${match.requested}"`;
}

/**
 * Resolves every item; any unknown or ambiguous name rejects the whole bundle
 * so a total is never computed over a partial list. The same product named
 * twice (for example "mouse" and "Logitech Mouse") becomes one line with the
 * quantities added.
 */
function resolveItems(items, findProduct) {
  const problems = [];
  const lines = new Map();
  for (const { productName, quantity } of items) {
    const match = findProduct(productName);
    if (!match.found) {
      problems.push(match);
      continue;
    }
    checkQuantity(quantity, match.product.name);
    const existing = lines.get(match.product.id);
    lines.set(match.product.id, { product: match.product, quantity: (existing?.quantity ?? 0) + quantity });
  }

  if (problems.length > 0) {
    const unknown = problems.filter((match) => !match.ambiguous).map(describeProblem);
    const ambiguous = problems.filter((match) => match.ambiguous).map(describeProblem);
    const parts = [
      unknown.length && `Not in the store catalogue: ${unknown.join(", ")}.`,
      ambiguous.length && `Ambiguous, name one product: ${ambiguous.join(", ")}.`,
    ].filter(Boolean);
    throw new RangeError(`${parts.join(" ")} No total was calculated.`);
  }
  return [...lines.values()];
}

/**
 * @param items   [{ productName, quantity }], 1 to MAX_BUNDLE_ITEMS lines
 * @param budget  optional budget in INR; fitsBudget is inclusive (total ≤ budget)
 * @returns { lines, total, allAvailable, unavailable, budget?, fitsBudget?, remaining?, overBy? }
 * @throws RangeError for unknown or ambiguous products, bad quantities or a bad budget
 */
export function calculateBundle({ items, budget }, findProduct = defaultFindProduct) {
  if (!Array.isArray(items) || items.length === 0 || items.length > STORE_RULES.MAX_BUNDLE_ITEMS) {
    throw new RangeError(`items must list 1 to ${STORE_RULES.MAX_BUNDLE_ITEMS} products.`);
  }
  if (budget !== undefined) {
    const error = checkBudgetAmount(budget, "budget");
    if (error) {
      throw new RangeError(error);
    }
  }

  const lines = resolveItems(items, findProduct).map(({ product, quantity }) => ({
    ...describeProduct(product),
    quantity,
    subtotal: product.price * quantity,
    enoughStock: product.stock >= quantity,
  }));
  const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const unavailable = lines.filter((line) => !line.enoughStock).map((line) => line.name);
  const result = { lines, total, allAvailable: unavailable.length === 0, unavailable };

  if (budget === undefined) {
    return result;
  }
  const fitsBudget = total <= budget;
  return {
    ...result,
    budget,
    fitsBudget,
    ...(fitsBudget ? { remaining: budget - total } : { overBy: total - budget }),
  };
}
