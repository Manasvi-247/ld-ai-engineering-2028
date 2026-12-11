// Prints document counts for the evidence screenshots. Never prints the connection string.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";

try {
  await connectDB();
  const [goals, plans, aiPlans] = await Promise.all([
    StudyGoal.countDocuments(),
    StudyPlan.countDocuments(),
    StudyPlan.countDocuments({ source: "ai" }),
  ]);
  console.log(`[db] StudyGoal count: ${goals}`);
  console.log(`[db] StudyPlan count: ${plans} (ai: ${aiPlans}, manual: ${plans - aiPlans})`);
} catch (error) {
  console.error("[db] count failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
