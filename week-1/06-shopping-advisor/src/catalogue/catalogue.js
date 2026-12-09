import { products as starterProducts } from "../data/products.js";
import { STORE_RULES } from "../limits.js";
import { checkBudgetAmount } from "./money.js";
import { CATEGORY_WORDS, PRODUCT_ALIASES } from "./productAliases.js";

/**
 * The business functions behind the store tools: plain, deterministic
 * JavaScript over the product list. No AI involved, and none of them changes
 * its input. Each takes the catalogue as a parameter (defaulting to the
 * starter data) so tests can pass their own.
 */

/**
 * Normalises a product or category name for matching: lower case, and every
 * run of characters that is not a letter or digit becomes one space.
 * "  MacBook-Air " → "macbook air".
 */
export function normaliseName(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Reads the RAM capacity in GB from the catalogue's text field.
 * "16GB" → 16, "8 gb" → 8; a missing or unreadable value → null, so a
 * product without RAM (an accessory) is never compared as 0.
 */
export function parseRamGB(ram) {
  if (typeof ram !== "string") {
    return null;
  }
  const match = ram.trim().match(/^(\d+)\s*GB$/i);
  return match ? Number(match[1]) : null;
}

/** True when a product has at least one unit in stock. */
export function isInStock(product) {
  return product.stock > 0;
}

/**
 * Builds the lookup index: every normalised key (product name, alias or
 * category word) → the products it names. Throws on data mistakes (an alias
 * for an unknown product, or one alias for two products) so they fail at
 * startup, not silently.
 */
export function buildProductIndex(products, aliases = PRODUCT_ALIASES, categoryWords = CATEGORY_WORDS) {
  const byName = new Map(products.map((product) => [product.name, product]));
  const index = new Map(products.map((product) => [normaliseName(product.name), { matchedBy: "name", products: [product] }]));

  for (const [name, words] of Object.entries(aliases)) {
    const product = byName.get(name);
    if (!product) {
      throw new Error(`Alias list refers to unknown product "${name}".`);
    }
    for (const word of words) {
      const key = normaliseName(word);
      const existing = index.get(key);
      if (existing && existing.products[0] !== product) {
        throw new Error(`Alias "${word}" is ambiguous: "${existing.products[0].name}" and "${name}".`);
      }
      if (!existing) {
        index.set(key, { matchedBy: "alias", products: [product] });
      }
    }
  }

  for (const [category, words] of Object.entries(categoryWords)) {
    const inCategory = products.filter((product) => product.category === category);
    for (const word of words) {
      const key = normaliseName(word);
      if (!index.has(key) && inCategory.length > 0) {
        index.set(key, { matchedBy: "category", products: inCategory });
      }
    }
  }
  return index;
}

function checkName(value, field) {
  if (typeof value !== "string") {
    throw new TypeError(`${field} must be a string.`);
  }
  if (normaliseName(value) === "") {
    throw new RangeError(`${field} must not be blank.`);
  }
  if (value.length > STORE_RULES.MAX_NAME_LENGTH) {
    throw new RangeError(`${field} must be at most ${STORE_RULES.MAX_NAME_LENGTH} characters.`);
  }
}

/**
 * Creates the exact product lookup over a catalogue and its alias table.
 *
 * Order: exact normalised name, then exact alias. A category word such as
 * "laptop" names several products, so it is ambiguous and the candidates are
 * listed instead of picking one.
 *
 * @returns (name) =>
 *   { found: true, product, matchedBy: "name" | "alias", requested }
 *   | { found: false, ambiguous: true, requested, candidates: [names] }
 *   | { found: false, ambiguous: false, requested, knownProducts: [names] }
 * @throws RangeError for a blank or over-long name
 */
export function createProductFinder(products = starterProducts, aliases = PRODUCT_ALIASES) {
  const index = buildProductIndex(products, aliases);
  const knownProducts = products.map((product) => product.name);

  return function findProduct(name) {
    checkName(name, "productName");
    const requested = name.trim();
    const match = index.get(normaliseName(name));
    if (!match) {
      return { found: false, ambiguous: false, requested, knownProducts };
    }
    if (match.products.length > 1) {
      return { found: false, ambiguous: true, requested, candidates: match.products.map((product) => product.name) };
    }
    return { found: true, product: match.products[0], matchedBy: match.matchedBy, requested };
  };
}

/** Lookup over the starter catalogue, built once. */
export const findProduct = createProductFinder();

/**
 * Resolves a category name or word ("laptops", "Accessory") to a catalogue
 * category.
 * @returns { found: true, category, requested } | { found: false, requested, knownCategories }
 */
export function resolveCategory(value, products = starterProducts, categoryWords = CATEGORY_WORDS) {
  checkName(value, "category");
  const requested = value.trim();
  const key = normaliseName(value);
  const categories = [...new Set(products.map((product) => product.category))];
  const category = categories.find(
    (name) => normaliseName(name) === key || (categoryWords[name] ?? []).some((word) => normaliseName(word) === key),
  );
  return category ? { found: true, category, requested } : { found: false, requested, knownCategories: categories };
}

function checkFilters({ maxPrice, minRamGB }) {
  if (maxPrice !== undefined) {
    const error = checkBudgetAmount(maxPrice, "maxPrice");
    if (error) {
      throw new RangeError(error);
    }
  }
  if (minRamGB !== undefined) {
    const { MIN_RAM_GB, MAX_RAM_GB } = STORE_RULES;
    if (!Number.isInteger(minRamGB) || minRamGB < MIN_RAM_GB || minRamGB > MAX_RAM_GB) {
      throw new RangeError(`minRamGB must be a whole number of GB from ${MIN_RAM_GB} to ${MAX_RAM_GB}.`);
    }
  }
}

/** The fields every store result shares for one product. */
export function describeProduct(product) {
  return {
    name: product.name,
    category: product.category,
    price: product.price,
    ramGB: parseRamGB(product.ram),
    stock: product.stock,
    inStock: isInStock(product),
  };
}

/**
 * Products in one category, optionally at or under a price (inclusive) and
 * with at least some RAM. Out-of-stock products are included, with their
 * stock, so the answer can disclose them; `inStock` says which can be bought.
 * When minRamGB is set, products with no RAM value (accessories) are
 * excluded and listed in `excludedWithoutRam`. Sorted by price, then name.
 *
 * @returns { found: true, category, filters, matches, inStockCount, excludedWithoutRam }
 *        | { found: false, requested, knownCategories }
 * @throws RangeError for an invalid maxPrice or minRamGB
 */
export function filterProducts({ category, maxPrice, minRamGB }, products = starterProducts) {
  checkFilters({ maxPrice, minRamGB });
  const resolved = resolveCategory(category, products);
  if (!resolved.found) {
    return resolved;
  }

  const inCategory = products.filter((product) => product.category === resolved.category);
  const excludedWithoutRam =
    minRamGB === undefined ? [] : inCategory.filter((product) => parseRamGB(product.ram) === null).map((product) => product.name);

  const matches = inCategory
    .filter((product) => maxPrice === undefined || product.price <= maxPrice)
    .filter((product) => {
      if (minRamGB === undefined) {
        return true;
      }
      const ramGB = parseRamGB(product.ram);
      return ramGB !== null && ramGB >= minRamGB;
    })
    .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name))
    .map(describeProduct);

  return {
    found: true,
    category: resolved.category,
    filters: { ...(maxPrice !== undefined && { maxPrice }), ...(minRamGB !== undefined && { minRamGB }) },
    matches,
    inStockCount: matches.filter((match) => match.inStock).length,
    excludedWithoutRam,
  };
}

/**
 * Availability of one product. Unknown and ambiguous names are reported as
 * such, never as "out of stock".
 * @returns { found: true, product: describeProduct(...), matchedBy, requested } | the finder's not-found result
 */
export function checkStock(name, finder = findProduct) {
  const match = finder(name);
  if (!match.found) {
    return match;
  }
  return { found: true, product: describeProduct(match.product), matchedBy: match.matchedBy, requested: match.requested };
}
