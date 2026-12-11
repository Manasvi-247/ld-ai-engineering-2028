import express from "express";
import cors from "cors";
import { createProfilesController } from "./controllers/profiles.js";
import { createPracticeController } from "./controllers/practice.js";
import { createProfilesRouter } from "./routes/profiles.js";
import { createPracticeRouter } from "./routes/practice.js";
import overview from "./routes/overview.js";
import { createInterviewer } from "./services/interviewer.service.js";
import { createEvaluator } from "./services/evaluator.service.js";
import { consoleLogger } from "./services/logger.js";
import { DEFAULT_CLIENT_ORIGIN } from "./config/env.js";

// The model client is passed in rather than imported, so tests run the real routes,
// controllers, prompts, parsers and MongoDB queries with a fake model and never reach Gemini.
export function createApp({ llm, modelName = "unknown-model", logger = consoleLogger, now, clientOrigin }) {
  const app = express();
  app.use(cors({ origin: clientOrigin || DEFAULT_CLIENT_ORIGIN }));
  app.use(express.json({ limit: "100kb" }));

  const practice = createPracticeController({
    interviewer: createInterviewer({ llm }),
    evaluator: createEvaluator({ llm }),
    modelName,
    logger,
    now,
  });

  app.get("/", (req, res) => res.json({ message: "Interview Prep API is running" }));
  app.use("/api/profiles", createProfilesRouter(createProfilesController({ logger })));
  app.use("/api/practice", createPracticeRouter(practice));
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
