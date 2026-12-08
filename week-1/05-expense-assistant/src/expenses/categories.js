import { CATEGORY_ALIASES } from "./categoryAliases.js";

/**
 * The expense categories this app knows: the five categories of the starter
 * data. The list is fixed (not derived from the current records) so that
 * add_expense has a stable set to validate against, and a known category with
 * no expenses yet reports INR 0 rather than "not found".
 */
export const CATEGORIES = Object.freeze(["food", "travel", "shopping", "entertainment", "utilities"]);

/**
 * Normalises a category for matching: lower case, and every run of characters
 * that is not a letter or digit becomes one space.
 * "  Eating-Out " → "eating out".
 */
export function normaliseCategory(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Builds a Map from every normalised key (category or alias) to its category.
 * Throws on data mistakes (an alias for an unknown category, or one alias
 * pointing at two categories) so they fail at startup, not silently.
 */
export function buildCategoryIndex(categories, aliases) {
  const index = new Map(categories.map((category) => [normaliseCategory(category), { category, matchedBy: "category" }]));

  for (const [category, words] of Object.entries(aliases)) {
    if (!categories.includes(category)) {
      throw new Error(`Alias list refers to unknown category "${category}".`);
    }
    for (const word of words) {
      const key = normaliseCategory(word);
      const existing = index.get(key);
      if (existing && existing.category !== category) {
        throw new Error(`Alias "${word}" is ambiguous: "${existing.category}" and "${category}".`);
      }
      if (!existing) {
        index.set(key, { category, matchedBy: "alias" });
      }
    }
  }
  return index;
}

/**
 * Creates a resolver from free text to a known category.
 * @returns (value: string) =>
 *   { found: true, category, matchedBy: "category" | "alias", requested }
 *   | { found: false, requested }
 */
export function createCategoryResolver({ categories = CATEGORIES, aliases = CATEGORY_ALIASES } = {}) {
  const index = buildCategoryIndex(categories, aliases);

  return function resolveCategory(value) {
    if (typeof value !== "string") {
      throw new TypeError("category must be a string.");
    }
    const requested = value.trim();
    const match = index.get(normaliseCategory(value));
    return match ? { found: true, ...match, requested } : { found: false, requested };
  };
}

/** Resolver over the app's categories and alias table, built once. */
export const resolveCategory = createCategoryResolver();
