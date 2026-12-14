import { Router } from "express";

export function createTutorRouter({ chat, deleteConversation }, { isDbUp, historyWindowMessages, summaryEnabled, summaryMinBatch }) {
  const router = Router();
  router.post("/chat", chat);
  router.delete("/conversations/:id", deleteConversation);
  // Lets scripts/demo.sh (and a load balancer) check the database and the token-budget settings.
  router.get("/health", (req, res) => {
    const up = isDbUp();
    res.status(up ? 200 : 503).json({
      status: up ? "ok" : "degraded",
      db: up ? "up" : "down",
      historyWindowMessages,
      summaryEnabled,
      summaryMinBatch,
    });
  });
  return router;
}
