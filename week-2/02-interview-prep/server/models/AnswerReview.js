import mongoose from "mongoose";
import { RUBRIC_KEYS, VERDICTS } from "../prompts/rubrics.js";

const sectionsSchema = new mongoose.Schema(
  {
    verdict: { type: String, required: true, enum: VERDICTS },
    correctPoints: { type: [{ type: String, maxlength: 500 }], default: [] },
    missingConcepts: { type: [{ type: String, maxlength: 500 }], default: [] },
    reasoning: { type: String, default: "", maxlength: 2000 },
    improvement: { type: String, required: true, maxlength: 1000 },
  },
  { _id: false },
);

// feedback is the evaluator's raw text; sections is that text parsed on the server.
const schema = new mongoose.Schema(
  {
    profileId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewProfile", required: true, index: true },
    practiceSetId: { type: mongoose.Schema.Types.ObjectId, ref: "PracticeSet" },
    questionNumber: { type: Number, min: 1, max: 10 },
    question: { type: String, required: true, trim: true, minlength: 5, maxlength: 1000 },
    answer: { type: String, required: true, trim: true, minlength: 1, maxlength: 5000 },
    rubric: { type: String, enum: RUBRIC_KEYS, default: "conceptual" },
    feedback: { type: String, required: true, maxlength: 20000 },
    sections: { type: sectionsSchema, required: true },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("AnswerReview", schema);
