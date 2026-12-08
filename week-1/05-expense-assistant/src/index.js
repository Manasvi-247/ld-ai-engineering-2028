import { config } from "./config.js";
import { expenseTools, runAgent } from "./agent/index.js";
import { createApp } from "./app.js";
import { createExpenseConfirmer } from "./assistant/confirmExpense.js";
import { createAssistant } from "./assistant/createAssistant.js";
import { ledger, pendingChanges } from "./expenses/state.js";
import { LIMITS } from "./limits.js";
import { createLogger } from "./utils/logger.js";

const logger = createLogger();

const ask = createAssistant({
  runAgent,
  logger,
  deadlineMs: config.requestTimeoutMs,
});

const confirmExpense = createExpenseConfirmer({ ledger, pendingChanges, logger });

const app = createApp({ ask, confirmExpense });

app.listen(config.port, () => {
  console.log(`Expense assistant listening on http://localhost:${config.port}`);
  console.log(`Using model: ${config.model} · tools: ${expenseTools.map((tool) => tool.name).join(", ")}`);
  console.log(
    `Limits: ${LIMITS.MAX_TOOL_CALLS_PER_REQUEST} tool calls/request · ${LIMITS.MODEL_CALLS_PER_RUN} model calls/run · ` +
      `${config.requestTimeoutMs / 1000}s deadline · prompt ≤ ${LIMITS.MAX_PROMPT_LENGTH} chars`,
  );
  console.log(`Expenses are held in memory: ${ledger.list().length} starter records; added expenses reset on restart.`);
});
