import { z } from "zod";
import { calculateBundle } from "../catalogue/bundle.js";
import { CURRENCY, formatInr } from "../catalogue/money.js";
import { STORE_RULES } from "../limits.js";
import { plural } from "../utils/logger.js";
import { defineTool } from "./defineTool.js";
import { SOURCE } from "./storeTools.js";
import { TOOL_NAMES } from "./toolNames.js";

export function toBundleOutput({ lines, total, allAvailable, unavailable, budget, fitsBudget, remaining, overBy }) {
  const output = {
    source: SOURCE,
    currency: CURRENCY,
    lines: lines.map(({ name, quantity, price, subtotal, stock, enoughStock }) => ({
      name,
      quantity,
      unitPrice: price,
      unitPriceText: formatInr(price),
      subtotal,
      subtotalText: formatInr(subtotal),
      stock,
      enoughStock,
    })),
    total,
    totalText: formatInr(total),
    allAvailable,
    ...(!allAvailable && {
      unavailable,
      unavailableNote: "Not enough stock for these items: the bundle cannot be bought as listed right now.",
    }),
  };
  if (budget === undefined) {
    return output;
  }
  return {
    ...output,
    budget,
    budgetText: formatInr(budget),
    fitsBudget,
    ...(fitsBudget ? { remaining, remainingText: formatInr(remaining) } : { overBy, overByText: formatInr(overBy) }),
  };
}

function describeBundle({ lines, total, unavailable, budget, fitsBudget, remaining, overBy }) {
  const parts = [`${plural(lines.length, "line")} · total ${formatInr(total)}`];
  if (budget !== undefined) {
    parts.push(
      fitsBudget
        ? `fits ${formatInr(budget)} (remaining ${formatInr(remaining)})`
        : `over ${formatInr(budget)} by ${formatInr(overBy)}`,
    );
  }
  if (unavailable.length > 0) {
    parts.push(`not enough stock: ${unavailable.join(", ")}`);
  }
  return parts.join(" · ");
}

/**
 * Bonus tool: calculate_bundle. Its schema keeps the model honest about
 * types; product names, quantities and the budget are checked again in code
 * (see calculateBundle), so a bad value comes back as a clear `{ "error" }`.
 */
export function createBundleTool({ findProduct, logger, now }) {
  return defineTool({
    logger,
    now,
    name: TOOL_NAMES.BUNDLE,
    description:
      "Calculates the combined store price of several products (with quantities) in JavaScript, checks that every " +
      "item has enough stock, and, when a budget is given, whether the total fits it (inclusive: a total equal to " +
      "the budget fits) with the amount remaining or over. Use it whenever the user asks for a total of more than " +
      "one item or whether a set of items fits a budget. Never add prices yourself.",
    schema: z.object({
      items: z
        .array(
          z.object({
            productName: z.string().max(STORE_RULES.MAX_NAME_LENGTH).describe('A product to include, e.g. "ASUS Vivobook" or "mouse".'),
            quantity: z
              .number()
              .int()
              .min(1)
              .max(STORE_RULES.MAX_QUANTITY)
              .describe(`How many units of this product, a whole number from 1 to ${STORE_RULES.MAX_QUANTITY}.`),
          }),
        )
        .min(1)
        .max(STORE_RULES.MAX_BUNDLE_ITEMS)
        .describe(`The selected products, 1 to ${STORE_RULES.MAX_BUNDLE_ITEMS} lines, each with a quantity.`),
      budget: z
        .number()
        .nonnegative()
        .max(STORE_RULES.MAX_AMOUNT)
        .optional()
        .describe("Optional total budget in INR, e.g. 60000. Omit it when the user gives no budget."),
    }),
    run: (args) => calculateBundle(args, findProduct),
    toOutput: toBundleOutput,
    summarise: describeBundle,
  });
}
