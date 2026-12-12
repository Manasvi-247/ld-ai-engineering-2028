import "dotenv/config";
import { loadConfig } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { createChatModel } from "./services/llm.service.js";
import { createFailingModel } from "./services/failingModel.js";
import { consoleLogger } from "./services/logger.js";

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(`[config] ${error.message}`);
  process.exit(1);
}

// `npm run start:provider-fail` swaps Gemini for a model that always throws, to show live
// that a provider error returns 502 and writes nothing. Nothing else changes.
const simulateFailure = process.argv.includes("--simulate-provider-failure");
const llm = simulateFailure
  ? createFailingModel()
  : createChatModel({ apiKey: config.geminiApiKey, model: config.geminiModel, maxOutputTokens: config.reviewMaxOutputTokens });
const modelName = simulateFailure ? "simulated-failure" : config.geminiModel;

const app = createApp({ llm, modelName, logger: consoleLogger, clientOrigin: config.clientOrigin });

try {
  await connectDB(config.mongoUri);
  app.listen(config.port, () => {
    console.log(`[api] listening on http://localhost:${config.port} · model ${modelName} · max output ${config.reviewMaxOutputTokens} tokens`);
    if (simulateFailure) console.log("[api] provider-failure mode: every model call fails → 502, nothing saved");
  });
} catch (error) {
  console.error("[db] startup failed:", error.name);
  process.exit(1);
}
