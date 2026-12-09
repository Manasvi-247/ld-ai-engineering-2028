import { z } from "zod";
import { checkStock, createProductFinder, describeProduct, filterProducts } from "../catalogue/catalogue.js";
import { CURRENCY, formatInr } from "../catalogue/money.js";
import { STORE_RULES } from "../limits.js";
import { plural } from "../utils/logger.js";
import { defineTool } from "./defineTool.js";
import { TOOL_NAMES } from "./toolNames.js";

/**
 * The three store tools from the brief. Each is independent and wraps one
 * business function from catalogue/catalogue.js; none of them can change the
 * catalogue.
 *
 * Every price is sent twice, as a number and as ready-made text
 * ("INR 55,000"), so the model can copy figures instead of re-typing them,
 * and every product carries explicit `inStock` and `purchasable` booleans.
 */

export const SOURCE = "store catalogue";

const NOT_FOUND_MESSAGE =
  "The store does not sell a product with this name. Do not guess a price or stock; tell the user it is not in " +
  "the store catalogue. You may mention the products the store does sell.";

const AMBIGUOUS_MESSAGE =
  "This name matches several products. Ask the user which one they mean, or look up each candidate by its full name.";

const OUT_OF_STOCK_NOTE =
  "Products with purchasable false are out of stock: mention them only together with the words \"out of stock\", " +
  "never as something the user can buy now.";

/** "In stock (5 units)" / "Out of stock: cannot be purchased right now". */
export function availabilityText({ stock, inStock }) {
  return inStock ? `In stock (${plural(stock, "unit")})` : "Out of stock: cannot be purchased right now";
}

/** The store facts for one product, as the model receives them. */
export function toProductFields({ name, category, price, ramGB, stock, inStock }, { withPrice = true } = {}) {
  return {
    name,
    ...(category !== undefined && { category }),
    ...(withPrice && { price, priceText: formatInr(price) }),
    ...(withPrice && { ram: ramGB === null ? "not applicable" : `${ramGB}GB` }),
    stock,
    inStock,
    purchasable: inStock,
    availability: availabilityText({ stock, inStock }),
  };
}

/** Shared output for a name the finder could not resolve to one product. */
export function toNotFoundOutput(match) {
  return match.ambiguous
    ? { found: false, ambiguous: true, requestedName: match.requested, candidates: match.candidates, message: AMBIGUOUS_MESSAGE }
    : { found: false, ambiguous: false, requestedName: match.requested, knownProducts: match.knownProducts, message: NOT_FOUND_MESSAGE };
}

function aliasNote(match) {
  return match.matchedBy === "alias" ? { requestedName: match.requested } : {};
}

export function toSearchOutput(match) {
  if (!match.found) {
    return toNotFoundOutput(match);
  }
  return { found: true, source: SOURCE, currency: CURRENCY, ...toProductFields(describeProduct(match.product)), ...aliasNote(match) };
}

export function toStockOutput(result) {
  if (!result.found) {
    return toNotFoundOutput(result);
  }
  return { found: true, source: SOURCE, ...toProductFields(result.product, { withPrice: false }), ...aliasNote(result) };
}

export function toFilterOutput(result) {
  if (!result.found) {
    return {
      found: false,
      requestedCategory: result.requested,
      knownCategories: result.knownCategories,
      message: "The store has no category with this name. Use one of the known categories.",
    };
  }
  const { maxPrice, minRamGB } = result.filters;
  return {
    found: true,
    source: SOURCE,
    category: result.category,
    currency: CURRENCY,
    filters: {
      ...(maxPrice !== undefined && { maxPrice, maxPriceText: `${formatInr(maxPrice)} or less (inclusive)` }),
      ...(minRamGB !== undefined && { minRamGB }),
    },
    count: result.matches.length,
    inStockCount: result.inStockCount,
    products: result.matches.map((match) => toProductFields(match)),
    ...(result.excludedWithoutRam.length > 0 && {
      excludedWithoutRam: result.excludedWithoutRam,
      excludedNote: "These products have no RAM value, so they cannot meet a RAM requirement.",
    }),
    ...(result.matches.length === 0 ? { message: "No products in this category match these filters." } : { note: OUT_OF_STOCK_NOTE }),
  };
}

function describeMatch(match) {
  if (!match.found) {
    return match.ambiguous ? `ambiguous: ${plural(match.candidates.length, "candidate")}` : "not found";
  }
  const alias = match.matchedBy === "alias" ? ` (alias "${match.requested}")` : "";
  const { name, price, stock, inStock } = describeProduct(match.product);
  return `${name}${alias} ${formatInr(price)} · ${inStock ? `in stock (${stock})` : "out of stock"}`;
}

function describeStock(result) {
  if (!result.found) {
    return result.ambiguous ? `ambiguous: ${plural(result.candidates.length, "candidate")}` : "not found";
  }
  const alias = result.matchedBy === "alias" ? ` (alias "${result.requested}")` : "";
  const { name, stock, inStock } = result.product;
  return `${name}${alias} ${inStock ? "in stock" : "out of stock"} (${plural(stock, "unit")})`;
}

function describeFilter(result) {
  if (!result.found) {
    return "unknown category";
  }
  const { maxPrice, minRamGB } = result.filters;
  const filters = [maxPrice !== undefined && `≤ ${formatInr(maxPrice)}`, minRamGB !== undefined && `≥ ${minRamGB}GB`].filter(Boolean);
  const names = result.matches.map((match) => match.name).join(", ");
  return (
    `${result.category}${filters.length ? ` ${filters.join(", ")}` : ""} → ${plural(result.matches.length, "match", "matches")}` +
    ` (${result.inStockCount} in stock)${names ? `: ${names}` : ""}`
  );
}

const productNameSchema = (purpose) =>
  z
    .string()
    .max(STORE_RULES.MAX_NAME_LENGTH)
    .describe(`${purpose}, e.g. "MacBook Air". Common short names such as "mac air", "asus" or "mouse" are accepted.`);

/** Creates the three store tools over a catalogue and its alias table. */
export function createStoreTools({ products, aliases, logger, now }) {
  const shared = { logger, now };
  const findProduct = createProductFinder(products, aliases);

  const searchProductTool = defineTool({
    ...shared,
    name: TOOL_NAMES.SEARCH_PRODUCT,
    description:
      "Exact lookup of ONE named product in this store's catalogue: returns its store price in INR, category, RAM, " +
      "stock and whether it can be purchased now. Use it when the user names a specific product (price, RAM or " +
      "details). Returns found: false for a product the store does not sell, and ambiguous: true with candidates " +
      "when the name matches several products. Not for budgets or categories (use filter_products).",
    schema: z.object({ productName: productNameSchema("The product the user named") }),
    run: ({ productName }) => findProduct(productName),
    toOutput: toSearchOutput,
    summarise: describeMatch,
  });

  const filterTool = defineTool({
    ...shared,
    name: TOOL_NAMES.FILTER,
    description:
      "Filters the store catalogue by category, with an optional maximum price (inclusive: a product priced exactly " +
      "maxPrice matches) and an optional minimum RAM. Returns every matching product sorted by price, INCLUDING " +
      "out-of-stock ones, each with stock, inStock and purchasable. Use it for budget, category or RAM questions " +
      "and for recommendations. Categories: laptop, accessories.",
    schema: z.object({
      category: z.string().max(STORE_RULES.MAX_NAME_LENGTH).describe('Product category: "laptop" or "accessories".'),
      maxPrice: z
        .number()
        .nonnegative()
        .max(STORE_RULES.MAX_AMOUNT)
        .optional()
        .describe("Optional highest store price in INR, inclusive, e.g. 60000. Omit it when the user gives no budget."),
      minRamGB: z
        .number()
        .int()
        .min(STORE_RULES.MIN_RAM_GB)
        .max(STORE_RULES.MAX_RAM_GB)
        .optional()
        .describe("Optional minimum RAM in GB as a whole number, e.g. 16. Products without RAM (accessories) are excluded when set."),
    }),
    run: (args) => filterProducts(args, products),
    toOutput: toFilterOutput,
    summarise: describeFilter,
  });

  const stockTool = defineTool({
    ...shared,
    name: TOOL_NAMES.STOCK,
    description:
      "Availability check for ONE named product in this store: returns units in stock, inStock and purchasable " +
      "(no price). Use it when the user asks whether a product is available or in stock. Returns found: false or " +
      "ambiguous: true like search_product.",
    schema: z.object({ productName: productNameSchema("The product whose availability the user asked about") }),
    run: ({ productName }) => checkStock(productName, findProduct),
    toOutput: toStockOutput,
    summarise: describeStock,
  });

  return { tools: [searchProductTool, filterTool, stockTool], findProduct };
}
