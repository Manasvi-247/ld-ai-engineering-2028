import mongoose from "mongoose";
import { EVIDENCE_LEVELS, LIMITS, OUTPUT_LIMITS, REVIEW_STATUSES } from "../services/limits.js";

const evidenceSchema = new mongoose.Schema(
  {
    quote: { type: String, required: true, maxlength: OUTPUT_LIMITS.quote },
    observation: { type: String, required: true, maxlength: OUTPUT_LIMITS.observation },
  },
  { _id: false },
);

const criterionReviewSchema = new mongoose.Schema(
  {
    criterion: { type: String, required: true },
    evidenceLevel: { type: String, required: true, enum: EVIDENCE_LEVELS },
    evidenceSeen: { type: [evidenceSchema], default: [] },
    missingEvidence: { type: [String], default: [] },
    suggestions: { type: [String], default: [] },
  },
  { _id: false },
);

const structuredSchema = new mongoose.Schema(
  {
    summary: { type: String, required: true, maxlength: OUTPUT_LIMITS.summary },
    criteria: { type: [criterionReviewSchema], default: [] },
  },
  { _id: false },
);

const usageSchema = new mongoose.Schema(
  {
    inputTokens: { type: Number, min: 0 },
    outputTokens: { type: Number, min: 0 },
    totalTokens: { type: Number, min: 0 },
    cachedTokens: { type: Number, min: 0 },
  },
  { _id: false },
);

// structured and draftFeedback are written once, when the draft is generated, and never
// changed. Approval only adds finalFeedback and approvedAt, so the model's draft and the
// instructor's released text always stay side by side.
const schema = new mongoose.Schema(
  {
    submission: { type: mongoose.Schema.Types.ObjectId, ref: "Submission", required: true },
    rubric: { type: mongoose.Schema.Types.ObjectId, ref: "Rubric", required: true },
    attempt: { type: Number, required: true, min: 1 },
    status: { type: String, enum: REVIEW_STATUSES, default: "draft" },
    structured: { type: structuredSchema, required: true },
    draftFeedback: { type: String, required: true, maxlength: 20000 },
    finalFeedback: { type: String, trim: true, maxlength: LIMITS.finalFeedback.max, default: null },
    approvedAt: { type: Date, default: null },
    flags: {
      droppedQuotes: { type: Number, min: 0, default: 0 },
      forcedInsufficient: { type: [String], default: [] },
    },
    usage: { type: usageSchema, default: null },
    model: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);

schema.index({ submission: 1, attempt: 1 }, { unique: true });
// At most one approved review per submission, enforced by MongoDB itself so two approvals of
// different drafts racing each other cannot both succeed.
schema.index({ submission: 1 }, { unique: true, partialFilterExpression: { status: "approved" }, name: "one_approved_per_submission" });

export default mongoose.model("Review", schema);
