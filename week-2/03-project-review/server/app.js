import express from "express";
import cors from "cors";
import { createRubricsController } from "./controllers/rubrics.js";
import { createSubmissionsController } from "./controllers/submissions.js";
import { createReviewsController } from "./controllers/reviews.js";
import { createRubricsRouter } from "./routes/rubrics.js";
import { createSubmissionsRouter } from "./routes/submissions.js";
import { createReviewsRouter } from "./routes/reviews.js";
import overview from "./routes/overview.js";
import health from "./routes/health.js";
import { createReviewer } from "./services/reviewer.service.js";
import { consoleLogger } from "./services/logger.js";
import { DEFAULT_CLIENT_ORIGIN } from "./config/env.js";

// The model client is passed in rather than imported, so tests run the real routes,
// controllers, prompts, checks and MongoDB queries with a fake model and never reach Gemini.
export function createApp({ llm, modelName = "unknown-model", logger = consoleLogger, now, clientOrigin }) {
  const app = express();
  app.use(cors({ origin: clientOrigin || DEFAULT_CLIENT_ORIGIN }));
  app.use(express.json({ limit: "100kb" }));

  const reviews = createReviewsController({ reviewer: createReviewer({ llm, logger, now }), modelName, logger });

  app.get("/", (req, res) => res.json({ message: "Project Review API is running" }));
  app.use("/api/health", health);
  app.use("/api/rubrics", createRubricsRouter(createRubricsController({ logger })));
  app.use("/api/submissions", createSubmissionsRouter(createSubmissionsController({ logger }), reviews));
  app.use("/api/reviews", createReviewsRouter(reviews));
  app.use("/api/overview", overview);
  app.use((req, res) => res.status(404).json({ error: "Route not found." }));

  // Express 5 forwards rejected promises here. Messages from Mongoose casts and parser
  // internals are replaced with short ones; database failures become a generic 500.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "The request body must be valid JSON." });
    if (err.type === "entity.too.large") return res.status(413).json({ error: "The request body is too large." });
    if (err.name === "ValidationError") {
      const first = Object.values(err.errors ?? {})[0];
      const message = first?.name === "CastError" ? `Invalid value for ${first.path}.` : first?.message;
      return res.status(400).json({ error: message ?? "Invalid data." });
    }
    if (err.name === "CastError") return res.status(400).json({ error: `Invalid value for ${err.path}.` });
    logger.error("db", `${req.method} ${req.path} → 500 ${err.name}`);
    return res.status(500).json({ error: "A database error occurred. Nothing was changed." });
  });

  return app;
}
