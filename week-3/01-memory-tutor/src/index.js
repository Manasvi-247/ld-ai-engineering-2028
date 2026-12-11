import "dotenv/config";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createFailingModel } from "./failingModel.js";
import { createChatModel } from "./llm.js";
import { createMemory, MEMORY_MODE_SUMMARY } from "./memory/index.js";
import { consoleLogger } from "./utils/logger.js";

let config;
try {
  config = loadConfig(process.env);
} catch (error) {
  console.error(`[config] ${error.message}`);
  process.exit(1);
}

// `npm run start:provider-fail` swaps Gemini for a model that always throws, to show
// live that a failed call returns 502 and leaves every history unchanged.
const simulateFailure = process.argv.includes("--simulate-provider-failure");
const model = simulateFailure
  ? createFailingModel()
  : createChatModel({ apiKey: config.geminiApiKey, model: config.geminiModel, maxOutputTokens: config.maxOutputTokens });
const modelName = simulateFailure ? "simulated-failure" : config.geminiModel;
// The summariser is the same Gemini model with a much smaller output cap.
const summaryModel = simulateFailure
  ? model
  : createChatModel({ apiKey: config.geminiApiKey, model: config.geminiModel, maxOutputTokens: config.summaryMaxOutputTokens });

// Created once: every request shares these model clients and this memory until the process exits.
const memory = createMemory(config.memoryMode);
const summary = { enabled: config.summaryEnabled, minBatch: config.summaryMinBatch };
const app = createApp({
  model,
  summaryModel,
  memory,
  logger: consoleLogger,
  timeoutMs: config.modelTimeoutMs,
  historyWindow: config.historyWindowMessages,
  summary,
});

app.listen(config.port, () => {
  console.log(`[api] memory tutor listening on http://localhost:${config.port} · model ${modelName}`);
  console.log(`[api] MEMORY_MODE=${memory.mode}: ${MEMORY_MODE_SUMMARY[memory.mode]}`);
  const window = config.historyWindowMessages ? `latest ${config.historyWindowMessages} messages sent` : "whole history sent";
  const summarised =
    summary.enabled && config.historyWindowMessages
      ? `older turns summarised (batches of ${summary.minBatch} messages, ≤ ${config.summaryMaxOutputTokens} tokens)`
      : "no summary";
  console.log(`[api] token budget: ${window} · ${summarised} · replies capped at ${config.maxOutputTokens} output tokens`);
  if (simulateFailure) console.log("[api] provider-failure mode: every model call fails → 502, history unchanged");
});
