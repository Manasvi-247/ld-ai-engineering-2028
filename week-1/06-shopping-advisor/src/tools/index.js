import { PRODUCT_ALIASES } from "../catalogue/productAliases.js";
import { products as starterProducts } from "../data/products.js";
import { createLogger } from "../utils/logger.js";
import { createBundleTool } from "./bundleTool.js";
import { createStoreTools } from "./storeTools.js";

/**
 * The four custom tools: the three store tools from the brief and the
 * calculate_bundle bonus tool. All read-only over the frozen catalogue.
 * The web search tool is created separately (see searchTool.js).
 */
export function createCustomTools({
  products = starterProducts,
  aliases = PRODUCT_ALIASES,
  logger = createLogger(),
  now = performance.now.bind(performance),
} = {}) {
  const { tools, findProduct } = createStoreTools({ products, aliases, logger, now });
  return [...tools, createBundleTool({ findProduct, logger, now })];
}
