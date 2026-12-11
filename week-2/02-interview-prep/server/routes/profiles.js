import { Router } from "express";
import { requireObjectIdParam } from "../services/validation.js";

export function createProfilesRouter({ createProfile, listProfiles, getProfile, listPracticeSets, listReviews }) {
  const router = Router();
  router.param("id", requireObjectIdParam);
  router.route("/").get(listProfiles).post(createProfile);
  router.get("/:id", getProfile);
  router.get("/:id/practice-sets", listPracticeSets);
  router.get("/:id/reviews", listReviews);
  return router;
}
