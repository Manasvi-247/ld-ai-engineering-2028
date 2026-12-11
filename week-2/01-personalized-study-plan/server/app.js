import express from "express";
import cors from "cors";
import goals from "./routes/goals.js";
import { createPlansRouter } from "./routes/plans.js";
import { createAiRouter } from "./routes/ai.js";
import { createAiPlanController } from "./controllers/aiPlans.js";
import { createChatController } from "./controllers/ai.js";
import { consoleLogger } from "./services/logger.js";

// The model client is passed in rather than imported, so tests run the real routes,
// controllers and MongoDB queries with a fake planner and never reach Gemini.
export function createApp({ planner, llm, logger = consoleLogger, now, clientOrigin }) {
  const app = express();
  app.use(cors({ origin: clientOrigin || "http://localhost:5173" }));
  // Room for a 50,000-character plan in multi-byte UTF-8; the length rule itself is checked in code.
  app.use(express.json({ limit: "256kb" }));

  app.get("/", (req, res) => res.json({ message: "StudyPilot API is running" }));
  app.use("/api/goals", goals);
  app.use("/api/plans", createPlansRouter({ ...createAiPlanController({ planner, logger, now }), logger }));
  app.use("/api/ai", createAiRouter(createChatController({ llm, logger })));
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
