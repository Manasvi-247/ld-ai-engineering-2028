import mongoose from "mongoose";

// timestamps: true keeps updatedAt current on every edit (including findByIdAndUpdate),
// which is what the plan preview hands out as goalVersion.
const schema = new mongoose.Schema(
  {
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    topics: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      validate: {
        validator: (topics) => topics.length > 0 && topics.every((topic) => topic.trim().length > 0),
        message: "Add at least one non-empty topic.",
      },
    },
    deadline: { type: Date, required: true },
    hoursPerDay: { type: Number, required: true, min: 0.5, max: 24 },
    proficiency: { type: String, enum: ["Beginner", "Intermediate", "Advanced"], default: "Beginner" },
    status: { type: String, enum: ["active", "completed"], default: "active" },
  },
  { timestamps: true },
);

export default mongoose.model("StudyGoal", schema);
