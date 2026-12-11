import { Router } from "express";

export function createPracticeRouter({ generate, review }) {
  const router = Router();
  router.post("/generate", generate);
  router.post("/review", review);
  return router;
}
