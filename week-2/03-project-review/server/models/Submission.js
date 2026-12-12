import mongoose from "mongoose";
import { LIMITS, SUBMISSION_STATUSES } from "../services/limits.js";

// status moves pending → reviewed only when an instructor approves a review; generating a
// draft never changes it.
const schema = new mongoose.Schema(
  {
    rubric: { type: mongoose.Schema.Types.ObjectId, ref: "Rubric", required: true, index: true },
    projectName: {
      type: String,
      required: true,
      trim: true,
      minlength: LIMITS.projectName.min,
      maxlength: LIMITS.projectName.max,
    },
    studentLabel: { type: String, trim: true, maxlength: LIMITS.studentLabel.max, default: "" },
    summary: { type: String, required: true, trim: true, minlength: LIMITS.summary.min, maxlength: LIMITS.summary.max },
    codeExcerpt: { type: String, maxlength: LIMITS.codeExcerpt.max, default: "" },
    status: { type: String, enum: SUBMISSION_STATUSES, default: "pending" },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("Submission", schema);
