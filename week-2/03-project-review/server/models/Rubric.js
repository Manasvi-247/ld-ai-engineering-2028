import mongoose from "mongoose";
import { LIMITS } from "../services/limits.js";

const criterionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: LIMITS.criterionName.min,
      maxlength: LIMITS.criterionName.max,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: LIMITS.criterionDescription.min,
      maxlength: LIMITS.criterionDescription.max,
    },
  },
  { _id: false },
);

// Rubrics are never edited after creation, so a review's rubric reference always points at
// the exact criteria the draft was generated against.
const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: LIMITS.rubricTitle.min, maxlength: LIMITS.rubricTitle.max },
    assignmentInstructions: {
      type: String,
      required: true,
      trim: true,
      minlength: LIMITS.instructions.min,
      maxlength: LIMITS.instructions.max,
    },
    criteria: {
      type: [criterionSchema],
      validate: [
        {
          validator: (list) => list.length >= LIMITS.criteria.min && list.length <= LIMITS.criteria.max,
          message: `A rubric needs ${LIMITS.criteria.min} to ${LIMITS.criteria.max} criteria.`,
        },
        {
          validator: (list) => new Set(list.map((c) => c.name.toLowerCase())).size === list.length,
          message: "Criterion names must be unique within a rubric.",
        },
      ],
    },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("Rubric", schema);
