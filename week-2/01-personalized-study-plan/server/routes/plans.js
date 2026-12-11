import { Router } from "express";
import {
  createPlan,
  createSetDayCompleted,
  deletePlan,
  getPlan,
  listPlans,
  updatePlan,
} from "../controllers/plans.js";
import { generatePlanRemoved } from "../controllers/aiPlans.js";
import { requireObjectIdParam } from "../services/validation.js";

export function createPlansRouter({ previewPlan, confirmPlan, logger }) {
  const router = Router();
  router.param("id", requireObjectIdParam);
  router.post("/preview", previewPlan);
  router.post("/confirm", confirmPlan);
  router.post("/generate", generatePlanRemoved);
  router.route("/").get(listPlans).post(createPlan);
  router.route("/:id").get(getPlan).patch(updatePlan).delete(deletePlan);
  router.patch("/:id/days/:day", createSetDayCompleted({ logger }));
  return router;
}
