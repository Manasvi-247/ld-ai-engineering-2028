import "dotenv/config";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { connectDB, databaseName, watchConnection } from "./db.js";
import { createFailingModel } from "./failingModel.js";
import { createChatModel } from "./llm.js";
import { createConversationStore } from "./memory/conversationStore.js";
import { consoleLogger, errorName } from "./utils/logger.js";

// `npm run start:db-down` points the server at a port where nothing listens, so every
// DB-backed request shows the controlled 500 live. Overridden here only; .env is untouched.
const DB_DOWN_URI = "mongodb://127.0.0.1:27999/ld-w3-03-db-down";

const simulateFailure = process.argv.includes("--simulate-provider-failure");
const simulateDbDown = process.argv.includes("--simulate-db-down");

let config;
try {
  config = loadConfig(simulateDbDown ? { ...process.env, MONGO_URI: DB_DOWN_URI } : process.env);
} catch (error) {
  console.error(`[config] ${error.message}`);
  process.exit(1);
}

// `npm run start:provider-fail` swaps Gemini for a model that always throws, to show
// live that a failed call returns 502 and writes nothing to MongoDB.
const model = simulateFailure
  ? createFailingModel()
  : createChatModel({ apiKey: config.geminiApiKey, model: config.geminiModel, maxOutputTokens: config.maxOutputTokens });
const modelName = simulateFailure ? "simulated-failure" : config.geminiModel;
// The summariser is the same Gemini model with a much smaller output cap.
const summaryModel = simulateFailure
  ? model
  : createChatModel({ apiKey: config.geminiApiKey, model: config.geminiModel, maxOutputTokens: config.summaryMaxOutputTokens });

// Created once: every request shares these model clients and this store until the process exits.
const summary = { enabled: config.summaryEnabled, minBatch: config.summaryMinBatch };
const app = createApp({
  model,
  summaryModel,
  store: createConversationStore(),
  logger: consoleLogger,
  timeoutMs: config.modelTimeoutMs,
  historyWindow: config.historyWindowMessages,
  summary,
});

function listen() {
  app.listen(config.port, () => {
    console.log(`[api] tutor listening on http://localhost:${config.port} · model ${modelName}`);
    console.log("[api] history: MongoDB (Conversation + Message collections), survives restarts");
    const window = config.historyWindowMessages ? `latest ${config.historyWindowMessages} messages sent` : "whole history sent";
    const summarised =
      summary.enabled && config.historyWindowMessages
        ? `older turns summarised (batches of ${summary.minBatch} messages, ≤ ${config.summaryMaxOutputTokens} tokens)`
        : "no summary";
    console.log(`[api] token budget: ${window} · ${summarised} · replies capped at ${config.maxOutputTokens} output tokens`);
    if (simulateFailure) console.log("[api] provider-failure mode: every model call fails → 502, nothing written");
    if (simulateDbDown) console.log("[api] db-down mode: DB-backed requests return 500 and chat never calls the model");
  });
}

if (simulateDbDown) {
  // Listens without a database on purpose: reads fail fast (no buffering), so every
  // DB-backed route returns a controlled 500 and chat never reaches the model.
  console.log(`[db] db-down mode: connecting to an unreachable MongoDB (database ${databaseName(DB_DOWN_URI)})`);
  connectDB(config.mongoUri, consoleLogger).catch((error) =>
    console.error(`[db] MongoDB unreachable (${errorName(error)}) · every DB-backed request returns 500; chat never calls the model`),
  );
  listen();
} else {
  try {
    await connectDB(config.mongoUri, consoleLogger);
  } catch (error) {
    console.error(
      `[db] startup failed: couldn't connect to MongoDB (${errorName(error)}) · database ${databaseName(config.mongoUri)}. ` +
        "Check MONGO_URI in server/.env and the cluster's network access.",
    );
    process.exit(1);
  }
  // Watched only after the first connect succeeds, so a failed startup isn't reported as a disconnect.
  watchConnection(consoleLogger);
  listen();
}
