import mongoose from "mongoose";
import { INTERVIEW_TYPES } from "../prompts/rubrics.js";

const questionSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true, min: 1, max: 10 },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    topic: { type: String, trim: true, maxlength: 60, default: null },
  },
  { _id: false },
);

// questionsText is the model's raw answer, kept for the plain-text view; questions is the
// same text parsed on the server, saved only when it holds exactly questionCount items.
const schema = new mongoose.Schema(
  {
    profileId: { type: mongoose.Schema.Types.ObjectId, ref: "InterviewProfile", required: true, index: true },
    interviewType: { type: String, enum: INTERVIEW_TYPES, default: "conceptual" },
    questionCount: { type: Number, required: true, min: 1, max: 10 },
    questionsText: { type: String, required: true, maxlength: 20000 },
    questions: {
      type: [questionSchema],
      validate: {
        validator(questions) {
          return questions.length === this.questionCount;
        },
        message: "The parsed questions must match questionCount.",
      },
    },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("PracticeSet", schema);
