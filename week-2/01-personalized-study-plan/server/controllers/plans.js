import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";
import { parsePlanSchedule } from "../services/planSchedule.js";
import { isObjectId } from "../services/validation.js";

function pickUpdates({ title, generatedPlan, tasks } = {}) {
  return Object.fromEntries(
    Object.entries({ title, generatedPlan, tasks }).filter(([, value]) => value !== undefined),
  );
}

export async function listPlans(req, res) {
  res.json(await StudyPlan.find().populate("goalId", "subject").sort({ createdAt: -1 }));
}

export async function getPlan(req, res) {
  const plan = await StudyPlan.findById(req.params.id).populate("goalId", "subject");
  if (!plan) return res.status(404).json({ error: "Plan not found." });
  res.json(plan);
}

// Manual plans only; AI plans are created through preview → confirm.
export async function createPlan(req, res) {
  const { goalId, title, generatedPlan, tasks = [] } = req.body ?? {};
  if (!isObjectId(goalId)) return res.status(400).json({ error: "goalId must be a valid MongoDB ObjectId." });
  if (!(await StudyGoal.exists({ _id: goalId }))) return res.status(404).json({ error: "Goal not found." });
  res.status(201).json(await StudyPlan.create({ goalId, title, generatedPlan, tasks, source: "manual" }));
}

// Editing an AI plan's text re-parses its schedule; days that still exist keep their
// completed state and date.
function reparseSchedule(plan, generatedPlan) {
  const previous = new Map(plan.schedule.map((day) => [day.day, day]));
  return parsePlanSchedule(generatedPlan).map((day) => ({
    ...day,
    date: day.date ?? previous.get(day.day)?.date ?? null,
    completed: previous.get(day.day)?.completed ?? false,
  }));
}

export async function updatePlan(req, res) {
  const updates = pickUpdates(req.body);
  if (typeof updates.generatedPlan === "string") {
    const plan = await StudyPlan.findById(req.params.id);
    if (!plan) return res.status(404).json({ error: "Plan not found." });
    if (plan.source === "ai") updates.schedule = reparseSchedule(plan, updates.generatedPlan);
  }
  const plan = await StudyPlan.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  });
  if (!plan) return res.status(404).json({ error: "Plan not found." });
  res.json(plan);
}

export function createSetDayCompleted({ logger }) {
  return async function setDayCompleted(req, res) {
    const day = Number(req.params.day);
    if (!/^\d{1,3}$/.test(req.params.day) || day < 1) {
      return res.status(400).json({ error: "The day must be a positive whole number." });
    }
    const { completed } = req.body ?? {};
    if (typeof completed !== "boolean") {
      return res.status(400).json({ error: "completed must be true or false." });
    }

    const plan = await StudyPlan.findOneAndUpdate(
      { _id: req.params.id, "schedule.day": day },
      { $set: { "schedule.$.completed": completed } },
      { new: true },
    ).populate("goalId", "subject");
    if (!plan) {
      const exists = await StudyPlan.exists({ _id: req.params.id });
      return res.status(404).json({ error: exists ? `Day ${day} is not part of this plan.` : "Plan not found." });
    }
    logger.info("plans", `day ${day} of ${plan.id} → ${completed ? "done" : "not done"}`);
    res.json(plan);
  };
}

export async function deletePlan(req, res) {
  if (!(await StudyPlan.findByIdAndDelete(req.params.id))) {
    return res.status(404).json({ error: "Plan not found." });
  }
  res.status(204).end();
}
