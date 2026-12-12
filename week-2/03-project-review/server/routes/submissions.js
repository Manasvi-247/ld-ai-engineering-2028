import { Router } from "express";
import { requireObjectIdParam } from "../services/validation.js";

export function createSubmissionsRouter(submissions, reviews) {
  const router = Router();
  router.param("id", requireObjectIdParam);
  router.post("/", submissions.create);
  router.get("/", submissions.list);
  router.get("/:id", submissions.get);
  router.post("/:id/reviews", reviews.generate);
  router.get("/:id/reviews", reviews.listForSubmission);
  return router;
}
