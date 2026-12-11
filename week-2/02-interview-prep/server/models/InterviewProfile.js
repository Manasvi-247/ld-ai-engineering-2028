import mongoose from "mongoose";
import { EXPERIENCE_LEVELS } from "../prompts/rubrics.js";

// The same limits are checked in services/validation.js before a write; the schema is the
// last line of defence for anything that reaches MongoDB another way (seed, shell).
const schema = new mongoose.Schema(
  {
    role: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    experienceLevel: { type: String, required: true, enum: EXPERIENCE_LEVELS },
    topics: {
      type: [{ type: String, trim: true, minlength: 1, maxlength: 40 }],
      validate: {
        validator: (topics) => topics.length >= 1 && topics.length <= 8,
        message: "Add between 1 and 8 topics.",
      },
    },
  },
  { timestamps: true, versionKey: false },
);

export default mongoose.model("InterviewProfile", schema);
