import express from "express";
import { createExpensesRouter } from "./routes/expenses.js";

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
 * Builds the Express app. The assistant pipeline (`ask`) and the confirm step
 * (`confirmExpense`) are injected so the whole HTTP layer can be tested
 * without API keys or network access.
 */
export function createApp({ ask, confirmExpense }) {
  if (typeof ask !== "function" || typeof confirmExpense !== "function") {
    throw new TypeError("createApp requires ask and confirmExpense functions.");
  }

  const app = express();
  app.use(express.json({ limit: "10kb" }));
  app.use("/expenses", createExpensesRouter({ ask, confirmExpense }));
  app.use(handleNotFound);
  app.use(handleError);
  return app;
}
