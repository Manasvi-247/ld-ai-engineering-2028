import express from "express";
import { createSupportRouter } from "./routes/support.js";

// Generous for a 2000-character complaint, small enough to refuse junk early.
const JSON_BODY_LIMIT = "16kb";

/**
 * Turns body-parser failures (malformed JSON, oversized body) into the same
 * `{ error }` shape as every other client error.
 */
function handleErrors(logger) {
  // Express recognises error handlers by their four parameters.
  return (err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must be valid JSON." });
    }
    if (err.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large." });
    }
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: "Invalid request." });
    }
    logger.error("[app] Unexpected error:", err?.message ?? err);
    return res.status(500).json({ error: "Internal server error." });
  };
}

/**
 * Builds the Express app. The model call is passed in rather than imported,
 * which keeps this module free of API keys and lets tests supply a fake.
 *
 * @param {object} deps
 * @param {(prompt: { systemInstruction: string, contents: string }) => Promise<string>} deps.generateText
 * @param {Pick<Console, "error">} [deps.logger]
 */
export function createApp({ generateText, logger = console }) {
  const app = express();
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use("/support", createSupportRouter({ generateText, logger }));

  app.use((req, res) => {
    res.status(404).json({ error: `Route ${req.method} ${req.path} not found.` });
  });
  app.use(handleErrors(logger));

  return app;
}
