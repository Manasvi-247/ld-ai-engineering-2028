// Seeds synthetic interview profiles. Idempotent: profiles are upserted by role + level, so
// running it again refreshes the topics without duplicating profiles. Practice sets and
// reviews are never touched.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import InterviewProfile from "../models/InterviewProfile.js";
import { SEED_PROFILES } from "./seedData.js";

if (!process.env.MONGO_URI?.trim()) {
  console.error("[seed] Missing MONGO_URI in server/.env");
  process.exit(1);
}

try {
  await connectDB(process.env.MONGO_URI.trim());
  for (const profile of SEED_PROFILES) {
    const saved = await InterviewProfile.findOneAndUpdate(
      { role: profile.role, experienceLevel: profile.experienceLevel },
      { $set: { topics: profile.topics } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
    console.log(`[seed] ${saved.id} ${saved.role} · ${saved.experienceLevel} · ${saved.topics.join(", ")}`);
  }
  console.log(`[db] InterviewProfile count: ${await InterviewProfile.countDocuments()}`);
} catch (error) {
  console.error("[seed] failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
