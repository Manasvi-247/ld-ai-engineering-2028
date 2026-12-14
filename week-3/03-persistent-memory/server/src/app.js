import express from "express";
import { createConversationsController } from "./conversations/conversationsController.js";
import { isDbUp as mongooseIsUp } from "./db.js";
import { createConversationsRouter } from "./routes/conversations.js";
import { createTutorRouter } from "./routes/tutor.js";
import { LIMITS } from "./routes/validation.js";
import { createTutorController, SUMMARY_OFF } from "./tutor/tutorController.js";
import { silentLogger } from "./utils/logger.js";
import { DEFAULT_HISTORY_WINDOW_MESSAGES, DEFAULT_MODEL_TIMEOUT_MS } from "./config.js";

// Express's body-parser errors, mapped to the contract's 400 with safe messages.
const BODY_ERRORS = Object.freeze({
  "entity.parse.failed": "Request body must be valid JSON.",
  "entity.too.large": `Request body is too large: prompt must be at most ${LIMITS.promptMax.toLocaleString("en-US")} characters.`,
});

/**
 * Builds the Express app. The model and the conversation store are passed in, so
 * tests run the real routes, validation, message assembly and MongoDB queries with
 * a fake model; a new app over the same database is exactly what a restart gives.
 */
export function createApp({
  model,
  summaryModel = model,
  store,
  logger = silentLogger,
  timeoutMs = DEFAULT_MODEL_TIMEOUT_MS,
  historyWindow = DEFAULT_HISTORY_WINDOW_MESSAGES,
  // Off unless the caller passes it (index.js turns it on from config), so a plain
  // app in tests behaves like the window-only version.
  summary = SUMMARY_OFF,
  now,
  isDbUp = mongooseIsUp,
}) {
  const controller = createTutorController({ store, model, summaryModel, timeoutMs, historyWindow, summary, logger, now });
  const conversations = createConversationsController({ store, logger });

  const app = express();
  app.use(express.json({ limit: "32kb" }));
  app.use(
    "/api/tutor",
    createTutorRouter(controller, {
      isDbUp,
      historyWindowMessages: historyWindow,
      summaryEnabled: summary.enabled,
      summaryMinBatch: summary.minBatch,
    }),
  );
  app.use("/api/conversations", createConversationsRouter(conversations));
  app.use((req, res) => res.status(404).json({ error: `Route ${req.method} ${req.path} not found.` }));

  // Express recognises error handlers by their four arguments.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const known = BODY_ERRORS[err?.type];
    if (known) {
      logger.info("tutor", `${req.method} ${req.path} → 400 ${known} (no model call)`);
      return res.status(400).json({ error: known });
    }
    // Never the error message or stack: driver errors can name hosts or the connection string.
    logger.error("api", `${req.method} ${req.path} → 500 ${err?.name ?? "Error"}`);
    return res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
