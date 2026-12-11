import { Router } from "express";

export function createTutorRouter({ chat, clearConversation }, { memoryMode, historyWindowMessages, summaryEnabled, summaryMinBatch }) {
  const router = Router();
  router.post("/chat", chat);
  router.delete("/conversations/:id", clearConversation);
  // Lets scripts/demo.sh check the stage and the token-budget settings before a demo.
  router.get("/health", (req, res) =>
    res.json({ status: "ok", memoryMode, historyWindowMessages, summaryEnabled, summaryMinBatch }),
  );
  return router;
}
