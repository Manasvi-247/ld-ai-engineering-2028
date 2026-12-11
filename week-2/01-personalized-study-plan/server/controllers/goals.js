import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";

const EDITABLE = ["subject", "topics", "deadline", "hoursPerDay", "proficiency", "status"];

function pickFields(body = {}) {
  return Object.fromEntries(EDITABLE.filter((key) => body[key] !== undefined).map((key) => [key, body[key]]));
}

export async function listGoals(req, res) {
  res.json(await StudyGoal.find().sort({ createdAt: -1 }));
}

export async function createGoal(req, res) {
  res.status(201).json(await StudyGoal.create(pickFields(req.body)));
}

// findByIdAndUpdate bumps updatedAt (schema timestamps), which invalidates open previews.
export async function updateGoal(req, res) {
  const goal = await StudyGoal.findByIdAndUpdate(req.params.id, pickFields(req.body), {
    new: true,
    runValidators: true,
  });
  if (!goal) return res.status(404).json({ error: "Goal not found." });
  res.json(goal);
}

export async function deleteGoal(req, res) {
  if (await StudyPlan.exists({ goalId: req.params.id })) {
    return res.status(409).json({ error: "Delete this goal's plans first." });
  }
  const goal = await StudyGoal.findByIdAndDelete(req.params.id);
  if (!goal) return res.status(404).json({ error: "Goal not found." });
  res.status(204).end();
}
