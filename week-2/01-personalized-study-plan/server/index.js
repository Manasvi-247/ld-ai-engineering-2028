import "dotenv/config";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { llm, modelName } from "./services/llm.service.js";
import { createPlanner } from "./services/planner.service.js";
import { consoleLogger } from "./services/logger.js";

const port = Number(process.env.PORT) || 8001;
const app = createApp({
  planner: createPlanner({ llm, modelName }),
  llm,
  logger: consoleLogger,
  clientOrigin: process.env.CLIENT_ORIGIN,
});

try {
  await connectDB();
  app.listen(port, () => console.log(`[api] listening on http://localhost:${port} · model ${modelName}`));
} catch (error) {
  console.error("[db] startup failed:", error.name);
  process.exit(1);
}
