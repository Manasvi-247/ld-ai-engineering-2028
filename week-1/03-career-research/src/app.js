import express from "express";
import { createCareerRouter } from "./routes/career.js";

/** Express's own body-parser errors, mapped to safe client messages. */
const BODY_PARSER_ERRORS = Object.freeze({
  "entity.parse.failed": { status: 400, error: "Request body must be valid JSON." },
  "entity.too.large": { status: 413, error: "Request body is too large." },
});

function handleNotFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found.` });
}

// Express recognises error handlers by their four-argument signature.
function handleError(err, req, res, next) {
  const known = BODY_PARSER_ERRORS[err?.type];
  if (known) {
    return res.status(known.status).json({ error: known.error });
  }
  console.error(`[app] unexpected error: ${err?.message ?? "unknown error"}`);
  return res.status(500).json({ error: "Internal server error." });
}

/**
 * Builds the Express app. The research pipeline (`analyze`) is injected so the
 * whole HTTP layer can be tested without API keys or network access.
 */
export function createApp({ analyze }) {
  if (typeof analyze !== "function") {
    throw new TypeError("createApp requires an analyze function.");
  }

  const app = express();
  app.use(express.json({ limit: "20kb" }));
  app.use("/career", createCareerRouter({ analyze }));
  app.use(handleNotFound);
  app.use(handleError);
  return app;
}
