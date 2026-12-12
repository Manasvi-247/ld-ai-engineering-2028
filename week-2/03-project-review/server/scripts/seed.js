// Seeds two synthetic rubrics and four pending submissions. Idempotent: it empties this
// assignment's three collections first, so every run starts from the same known state.
// It only ever touches the database named in MONGO_URI.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";
import { EXPRESS_RUBRIC, REACT_RUBRIC, SEED_SUBMISSIONS } from "./seedData.js";

if (!process.env.MONGO_URI?.trim()) {
  console.error("[seed] Missing MONGO_URI in server/.env");
  process.exit(1);
}

try {
  await connectDB(process.env.MONGO_URI.trim());
  await Promise.all([Rubric, Submission, Review].map((Model) => Model.deleteMany({})));
  await Promise.all([Rubric, Submission, Review].map((Model) => Model.syncIndexes()));

  const [express, react] = await Rubric.create([EXPRESS_RUBRIC, REACT_RUBRIC]);
  const rubrics = { express, react };
  console.log(`[seed] rubric ${express.id} "${express.title}" · ${express.criteria.length} criteria`);
  console.log(`[seed] rubric ${react.id} "${react.title}" · ${react.criteria.length} criteria`);

  for (const { rubricKey, ...fields } of SEED_SUBMISSIONS) {
    const saved = await Submission.create({ ...fields, rubric: rubrics[rubricKey]._id });
    const code = saved.codeExcerpt ? `code ${saved.codeExcerpt.length} chars` : "summary only";
    console.log(`[seed] submission ${saved.id} "${saved.projectName}" (${saved.studentLabel}) · ${code}`);
  }

  const [r, s, v] = await Promise.all([Rubric, Submission, Review].map((Model) => Model.countDocuments()));
  console.log(`[db] counts · rubrics ${r} · submissions ${s} · reviews ${v}`);
} catch (error) {
  console.error("[seed] failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
