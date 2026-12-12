import { Router } from "express";
import { getOverview } from "../controllers/overview.js";

const router = Router();
router.get("/", getOverview);

export default router;
