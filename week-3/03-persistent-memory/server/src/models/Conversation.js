import mongoose from "mongoose";
import { CONVERSATION_ID_PATTERN, LIMITS } from "../routes/validation.js";

/**
 * One document per conversation: metadata and the rolling summary, never the
 * messages themselves. `_id` is the client's conversationId string (not an
 * ObjectId), so the same id the client sends in POST /chat is the primary key
 * and an upsert can create the document on the first successful turn.
 */
const conversationSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      match: CONVERSATION_ID_PATTERN,
      maxlength: LIMITS.conversationIdMax,
    },
    // The first prompt, set once by $setOnInsert and never changed afterwards.
    title: { type: String, required: true, maxlength: LIMITS.titleMax },
    summary: { type: String, default: "" },
    // Oldest messages covered by `summary`; always whole user/assistant pairs.
    summarizedCount: { type: Number, default: 0, min: 0 },
  },
  {
    collection: "conversations",
    timestamps: true,
    versionKey: false,
    // Fail fast instead of queueing operations while MongoDB is unreachable,
    // so a down database becomes a controlled 500 instead of a hung request.
    bufferCommands: false,
  },
);

// Serves GET /api/conversations: most recently updated first, id as a stable tie-breaker.
conversationSchema.index({ updatedAt: -1, _id: 1 });

export const Conversation = mongoose.models.Conversation ?? mongoose.model("Conversation", conversationSchema);
