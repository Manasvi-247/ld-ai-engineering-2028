import { Router } from "express";
import { requireObjectIdParam } from "../services/validation.js";

export function createReviewsRouter({ approve }) {
  const router = Router();
  router.param("id", requireObjectIdParam);
  router.patch("/:id/approve", approve);
  return router;
}
