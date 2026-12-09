/** Names the model uses to call the tools (the JavaScript variable names are separate). */
export const TOOL_NAMES = Object.freeze({
  SEARCH_PRODUCT: "search_product",
  FILTER: "filter_products",
  STOCK: "check_stock",
  BUNDLE: "calculate_bundle",
  /** TavilySearch's default name. */
  WEB_SEARCH: "tavily_search",
});

/** The custom tools that read the store catalogue (every tool except web search). */
export const STORE_TOOL_NAMES = Object.freeze([
  TOOL_NAMES.SEARCH_PRODUCT,
  TOOL_NAMES.FILTER,
  TOOL_NAMES.STOCK,
  TOOL_NAMES.BUNDLE,
]);
