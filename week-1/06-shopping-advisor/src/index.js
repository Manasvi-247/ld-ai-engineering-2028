import { config } from "./config.js";
import { runAgent, shoppingTools } from "./agent/index.js";
import { createAdvisor } from "./advisor/createAdvisor.js";
import { createApp } from "./app.js";
import { products } from "./data/products.js";
import { LIMITS } from "./limits.js";
import { createLogger } from "./utils/logger.js";

const ask = createAdvisor({
  runAgent,
  logger: createLogger(),
  deadlineMs: config.requestTimeoutMs,
  products,
});

const app = createApp({ ask });

app.listen(config.port, () => {
  console.log(`Shopping advisor listening on http://localhost:${config.port}`);
  console.log(`Using model: ${config.model} · tools: ${shoppingTools.map((tool) => tool.name).join(", ")}`);
  console.log(
    `Limits: ${LIMITS.MAX_TOOL_CALLS_PER_REQUEST} tool calls/request (≤ ${LIMITS.MAX_SEARCHES_PER_REQUEST} web searches) · ` +
      `${LIMITS.MODEL_CALLS_PER_RUN} model calls/run · ${config.requestTimeoutMs / 1000}s deadline · ` +
      `prompt ≤ ${LIMITS.MAX_PROMPT_LENGTH} chars`,
  );
  console.log(`Catalogue: ${products.length} products (read-only) · web search: Tavily (basic, ${LIMITS.SEARCH_RESULTS} results, past year)`);
});
