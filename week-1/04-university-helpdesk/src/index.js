import { config } from "./config.js";
import { runAgent } from "./agent/index.js";
import { createApp } from "./app.js";
import { createHelpdesk } from "./helpdesk/createHelpdesk.js";
import { LIMITS } from "./limits.js";
import { TOPIC_NAMES } from "./tools/lookup.js";
import { TOOL_NAME } from "./tools/universityInfoTool.js";
import { createLogger } from "./utils/logger.js";

const ask = createHelpdesk({
  runAgent,
  logger: createLogger(),
  deadlineMs: config.requestTimeoutMs,
});

const app = createApp({ ask });

app.listen(config.port, () => {
  console.log(`University helpdesk listening on http://localhost:${config.port}`);
  console.log(`Using model: ${config.model} · tool: ${TOOL_NAME} (${TOPIC_NAMES.length} topics: ${TOPIC_NAMES.join(", ")})`);
  console.log(
    `Limits: ${LIMITS.MAX_TOOL_CALLS_PER_REQUEST} tool calls/request · ${LIMITS.MODEL_CALLS_PER_RUN} model calls/run · ` +
      `${config.requestTimeoutMs / 1000}s deadline · prompt ≤ ${LIMITS.MAX_PROMPT_LENGTH} chars`,
  );
});
