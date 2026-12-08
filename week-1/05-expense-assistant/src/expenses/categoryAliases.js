/**
 * Other words people (and the model) use for each expense category.
 *
 * This is our own lookup data, not part of the starter data. Matching is exact
 * after normalisation (see normaliseCategory), so "Eating Out" matches
 * "eating out" but an unrelated word such as "rent" matches nothing. There is
 * no fuzzy matching: a category the records do not have must stay not found.
 */
export const CATEGORY_ALIASES = Object.freeze({
  food: ["groceries", "grocery", "dining", "dining out", "restaurant", "restaurants", "eating out", "meals"],
  travel: ["transport", "transportation", "commute", "commuting", "trips", "trip"],
  shopping: ["clothes", "clothing"],
  entertainment: ["movies", "movie", "streaming"],
  utilities: ["utility", "bills", "bill", "electricity"],
});
