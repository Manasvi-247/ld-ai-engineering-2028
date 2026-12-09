/**
 * A simple keyword check for whether the user asked for an external
 * comparison or market research. It only decides whether a web search is
 * worth a `[guard]` log line ("web search used for a store-only question");
 * it never routes, blocks or changes the answer, because a keyword list
 * cannot judge intent reliably and the agent must stay free to decide which
 * tools a question needs.
 */
const COMPARISON_PATTERN =
  /\b(?:compar\w*|online|market|other\s+(?:stores?|shops?|sellers?|retailers?|websites?|sites?)|cheaper|elsewhere|amazon|flipkart|price\s+elsewhere|internet|web)\b/i;

export function hasComparisonIntent(prompt) {
  return COMPARISON_PATTERN.test(prompt);
}
