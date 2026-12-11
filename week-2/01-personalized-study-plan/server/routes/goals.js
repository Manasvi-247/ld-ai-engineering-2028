import { Router } from "express";
import { createGoal, deleteGoal, listGoals, updateGoal } from "../controllers/goals.js";
import { requireObjectIdParam } from "../services/validation.js";

const router = Router();
router.param("id", requireObjectIdParam);
router.route("/").get(listGoals).post(createGoal);
router.route("/:id").patch(updateGoal).delete(deleteGoal);

export default router;
