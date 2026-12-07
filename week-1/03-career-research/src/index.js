import { config } from "./config.js";
import { runAgent } from "./agent/index.js";
import { llm } from "./llm.js";
import { createApp } from "./app.js";
import { LIMITS } from "./limits.js";
import { createCareerAnalyzer } from "./research/analyzeCareer.js";
import { createLogger } from "./utils/logger.js";
import { createTtlCache } from "./utils/ttlCache.js";

const analyze = createCareerAnalyzer({
  runAgent,
  reviseAnswer: (messages, options) => llm.invoke(messages, options),
  logger: createLogger(),
  cache: createTtlCache({ ttlMs: config.cacheTtlMs, maxEntries: LIMITS.CACHE_MAX_ENTRIES }),
  deadlineMs: config.requestTimeoutMs,
});

const app = createApp({ analyze });

app.listen(config.port, () => {
  console.log(`Career research assistant listening on http://localhost:${config.port}`);
  console.log(`Using model: ${config.model} · search: Tavily (basic, ${LIMITS.SEARCH_RESULTS} results, past year)`);
  console.log(
    `Limits: ${LIMITS.MAX_SEARCHES_PER_REQUEST} searches/request · ${LIMITS.MODEL_CALLS_PER_RUN} model calls/run · ` +
      `${config.requestTimeoutMs / 1000}s deadline · cache ${config.cacheTtlMs / 60_000} min (in memory)`,
  );
});
