// Seeds synthetic study goals for the demo. Idempotent: goals are upserted by subject, so
// running it again refreshes the deadlines relative to today without duplicating goals.
// Plans are never touched.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import StudyGoal from "../models/StudyGoal.js";
import { seedGoals } from "./seedData.js";

try {
  await connectDB();
  for (const goal of seedGoals(new Date())) {
    const saved = await StudyGoal.findOneAndUpdate({ subject: goal.subject }, goal, {
      upsert: true,
      new: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    });
    console.log(
      `[seed] ${saved.subject.padEnd(22)} ${saved.id} · deadline ${saved.deadline.toISOString().slice(0, 10)} · ${saved.hoursPerDay} h/day · ${saved.proficiency}`,
    );
  }
  console.log(`[db] StudyGoal count: ${await StudyGoal.countDocuments()}`);
} catch (error) {
  console.error("[seed] failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
