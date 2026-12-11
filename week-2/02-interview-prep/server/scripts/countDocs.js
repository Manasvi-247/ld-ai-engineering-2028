// Prints document counts per collection for the evidence screenshots. Nothing else: no
// documents, no connection string.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";

if (!process.env.MONGO_URI?.trim()) {
  console.error("[db] Missing MONGO_URI in server/.env");
  process.exit(1);
}

try {
  await connectDB(process.env.MONGO_URI.trim());
  for (const Model of [InterviewProfile, PracticeSet, AnswerReview]) {
    console.log(`[db] ${Model.modelName.padEnd(16)} ${await Model.countDocuments()}`);
  }
} catch (error) {
  console.error("[db] count failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
