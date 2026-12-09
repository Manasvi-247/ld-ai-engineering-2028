/**
 * Other names people (and the model) use for the store's products, and the
 * words that name a whole category.
 *
 * This is our own lookup data, not part of the starter data. Matching is exact
 * after normalisation (see normaliseName), so "Mac Air" matches "mac air" but
 * an unrelated word such as "tablet" or "air" on its own matches nothing.
 * There is no fuzzy matching: a product the store does not sell must stay
 * not found.
 */
export const PRODUCT_ALIASES = Object.freeze({
  "MacBook Air": ["macbook", "mac air", "macbook air"],
  "ASUS Vivobook": ["vivobook", "asus"],
  "Lenovo IdeaPad": ["ideapad", "lenovo"],
  "Dell Inspiron": ["dell", "inspiron"],
  "Logitech Mouse": ["mouse", "logitech"],
  "Mechanical Keyboard": ["keyboard", "mech keyboard"],
});

/**
 * Words for each catalogue category. As a product name they are ambiguous
 * (the lookup lists the candidates); as a filter category they select it.
 */
export const CATEGORY_WORDS = Object.freeze({
  laptop: ["laptop", "laptops", "notebook", "notebooks"],
  accessories: ["accessories", "accessory"],
});
