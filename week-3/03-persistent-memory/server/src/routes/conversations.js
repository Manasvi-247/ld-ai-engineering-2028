import { Router } from "express";

export function createConversationsRouter({ list, messages }) {
  const router = Router();
  router.get("/", list);
  router.get("/:id/messages", messages);
  return router;
}
