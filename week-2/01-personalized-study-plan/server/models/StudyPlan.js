import mongoose from "mongoose";

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 500 },
  completed: { type: Boolean, default: false },
});

// One planner-sheet row, parsed by the server from the approved plan text.
const scheduleItemSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, maxlength: 40, default: null },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    minutes: { type: Number, min: 0, max: 1440, default: null },
  },
  { _id: false },
);

const scheduleDaySchema = new mongoose.Schema(
  {
    day: { type: Number, required: true, min: 1 },
    date: { type: String, default: null },
    hours: { type: Number, min: 0, default: null },
    items: [scheduleItemSchema],
    completed: { type: Boolean, default: false },
  },
  { _id: false },
);

const schema = new mongoose.Schema(
  {
    goalId: { type: mongoose.Schema.Types.ObjectId, ref: "StudyGoal", required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    generatedPlan: { type: String, default: "", maxlength: 50000 },
    source: { type: String, enum: ["manual", "ai"], default: "manual" },
    // Set only on AI plans saved from a preview. The unique index makes MongoDB refuse a
    // second plan for the same preview, even when two confirm requests race.
    previewId: { type: String, trim: true, maxlength: 64 },
    tasks: [taskSchema],
    // AI plans only; manual plans keep using tasks.
    schedule: { type: [scheduleDaySchema], default: [] },
  },
  { timestamps: true },
);

schema.index({ previewId: 1 }, { unique: true, sparse: true });

export default mongoose.model("StudyPlan", schema);
