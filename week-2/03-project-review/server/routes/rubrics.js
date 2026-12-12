import { Router } from "express";
import { requireObjectIdParam } from "../services/validation.js";

export function createRubricsRouter({ create, list, get }) {
  const router = Router();
  router.param("id", requireObjectIdParam);
  router.post("/", create);
  router.get("/", list);
  router.get("/:id", get);
  return router;
}
