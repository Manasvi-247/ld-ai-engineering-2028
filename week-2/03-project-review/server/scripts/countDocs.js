// Prints document counts for the evidence screenshots. Nothing else: no documents, no
// connection string.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";

if (!process.env.MONGO_URI?.trim()) {
  console.error("[db] Missing MONGO_URI in server/.env");
  process.exit(1);
}

try {
  await connectDB(process.env.MONGO_URI.trim());
  const [rubrics, pending, reviewed, drafts, approved] = await Promise.all([
    Rubric.countDocuments(),
    Submission.countDocuments({ status: "pending" }),
    Submission.countDocuments({ status: "reviewed" }),
    Review.countDocuments({ status: "draft" }),
    Review.countDocuments({ status: "approved" }),
  ]);
  console.log(`[db] rubrics      ${rubrics}`);
  console.log(`[db] submissions  ${pending + reviewed} (pending ${pending}, reviewed ${reviewed})`);
  console.log(`[db] reviews      ${drafts + approved} (drafts ${drafts}, approved ${approved})`);
} catch (error) {
  console.error("[db] count failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
