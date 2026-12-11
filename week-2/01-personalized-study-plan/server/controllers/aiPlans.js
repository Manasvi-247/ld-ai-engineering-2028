import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";
import { evaluatePlanWindow } from "../services/planDates.js";
import { parsePlanSchedule } from "../services/planSchedule.js";
import { newPreviewId, parseConfirmBody, parsePreviewBody } from "../services/validation.js";
import { seconds } from "../services/logger.js";

const GENERATION_FAILED = "The plan could not be generated. Nothing was saved.";
const STALE_PREVIEW = "This goal changed after the preview. Generate a fresh preview.";
const ALREADY_SAVED = "This preview has already been saved.";
const GOAL_NOT_FOUND = "Study goal not found.";

function isDuplicateKey(error) {
  return error?.code === 11000;
}

function defaultTitle(goal, days) {
  const title = `${goal.subject} study plan (${days} ${days === 1 ? "day" : "days"})`;
  return title.length > 120 ? `${goal.subject.slice(0, 100).trim()} study plan` : title;
}

// Preview and confirm are split on purpose: preview may call the model but never writes;
// confirm writes the student-approved text but never calls the model.
export function createAiPlanController({ planner, now = () => new Date(), logger }) {
  async function countPlans() {
    logger.info("db", `StudyPlan count: ${await StudyPlan.countDocuments()}`);
  }

  async function previewPlan(req, res) {
    const parsed = parsePreviewBody(req.body);
    if (parsed.error) {
      logger.info("plans", `preview → 400 ${parsed.error} (no model call)`);
      return res.status(400).json({ error: parsed.error });
    }
    const { goalId } = parsed.value;

    const goal = await StudyGoal.findById(goalId);
    if (!goal) {
      logger.info("plans", `preview ${goalId} → 404 goal not found (no model call)`);
      return res.status(404).json({ error: GOAL_NOT_FOUND });
    }

    const window = evaluatePlanWindow(goal, now());
    if (!window.ok) {
      logger.info("plans", `preview ${goalId} → 400 ${window.error} (no model call)`);
      return res.status(400).json({ error: window.error });
    }

    const started = Date.now();
    let generatedPlan;
    try {
      generatedPlan = await planner.generateStudyPlan({ goal, window });
    } catch (error) {
      logger.error("plans", `preview ${goalId} → 502 model ${planner.modelName} failed (${error.name}) · nothing saved`);
      return res.status(502).json({ error: GENERATION_FAILED });
    }
    const took = seconds(Date.now() - started);
    if (typeof generatedPlan !== "string" || !generatedPlan.trim()) {
      logger.error("plans", `preview ${goalId} → 502 empty model answer · model ${took} · nothing saved`);
      return res.status(502).json({ error: GENERATION_FAILED });
    }

    const text = generatedPlan.trim();
    const schedule = parsePlanSchedule(text, { dayDates: window.dayDates, hoursPerDay: goal.hoursPerDay });
    logger.info(
      "plans",
      `preview ${goalId} → ${window.days} days · ${window.availableHours} h · model ${planner.modelName} ${took} · ${schedule.length} days parsed · no db write`,
    );
    return res.json({
      goalId: goal.id,
      days: window.days,
      availableHours: window.availableHours,
      goalVersion: goal.updatedAt.toISOString(),
      generatedPlan: text,
      schedule,
      previewId: newPreviewId(),
      hoursPerDay: goal.hoursPerDay,
      proficiency: goal.proficiency,
      startDate: window.startDate,
      endDate: window.endDate,
    });
  }

  async function respondAlreadySaved(res, goalId, previewId) {
    const existing = await StudyPlan.findOne({ previewId }, { _id: 1 });
    logger.info("plans", `confirm ${goalId} → 409 previewId already saved as StudyPlan ${existing?.id} · no new document`);
    return res.status(409).json({ error: ALREADY_SAVED, planId: existing?.id });
  }

  async function confirmPlan(req, res) {
    const parsed = parseConfirmBody(req.body);
    if (parsed.error) {
      logger.info("plans", `confirm → 400 ${parsed.error}`);
      return res.status(400).json({ error: parsed.error });
    }
    const { goalId, goalVersion, generatedPlan, previewId, title } = parsed.value;

    const goal = await StudyGoal.findById(goalId);
    if (!goal) {
      logger.info("plans", `confirm ${goalId} → 404 goal not found`);
      return res.status(404).json({ error: GOAL_NOT_FOUND });
    }

    if (previewId && (await StudyPlan.exists({ previewId }))) {
      return respondAlreadySaved(res, goalId, previewId);
    }

    const currentVersion = goal.updatedAt.toISOString();
    if (new Date(goalVersion).getTime() !== goal.updatedAt.getTime()) {
      logger.info("plans", `confirm ${goalId} → 409 stale (preview of ${goalVersion}, goal updated ${currentVersion})`);
      return res.status(409).json({ error: STALE_PREVIEW, goalVersion: currentVersion });
    }

    const window = evaluatePlanWindow(goal, now());
    if (!window.ok) {
      logger.info("plans", `confirm ${goalId} → 400 ${window.error}`);
      return res.status(400).json({ error: window.error });
    }

    // The schedule is always parsed here from the approved text; a client-sent one is ignored.
    const schedule = parsePlanSchedule(generatedPlan, { dayDates: window.dayDates, hoursPerDay: goal.hoursPerDay });
    try {
      const plan = await StudyPlan.create({
        goalId: goal._id,
        title: title ?? defaultTitle(goal, window.days),
        generatedPlan,
        source: "ai",
        previewId,
        tasks: [],
        schedule: schedule.map((day) => ({ ...day, completed: false })),
      });
      logger.info("plans", `confirm ${goalId} → StudyPlan ${plan.id} created (source ai, ${schedule.length} days, no model call)`);
      await countPlans();
      return res.status(201).json(plan);
    } catch (error) {
      // Two confirms for one preview can both pass the exists() check; the unique index decides.
      if (previewId && isDuplicateKey(error)) return respondAlreadySaved(res, goalId, previewId);
      throw error;
    }
  }

  return { previewPlan, confirmPlan };
}

export function generatePlanRemoved(req, res) {
  res.status(410).json({
    error: "POST /api/plans/generate has been replaced. Use POST /api/plans/preview, then POST /api/plans/confirm.",
  });
}
