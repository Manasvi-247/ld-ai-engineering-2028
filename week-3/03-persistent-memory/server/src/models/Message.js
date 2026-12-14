import mongoose from "mongoose";
import { ROLES } from "../memory/messages.js";

/**
 * One document per stored message. `conversationId` holds the Conversation's
 * string _id by value: MongoDB does not enforce it as a foreign key, so the
 * application writes and deletes both sides itself.
 */
const messageSchema = new mongoose.Schema(
  {
    conversationId: { type: String, required: true },
    role: { type: String, required: true, enum: ROLES },
    content: { type: String, required: true },
  },
  {
    collection: "messages",
    timestamps: true,
    versionKey: false,
    bufferCommands: false,
  },
);

// Matches the history query exactly (equality on conversationId, then sort by
// createdAt and _id), so reading one conversation never scans the others and
// equal timestamps still come back in a deterministic order.
messageSchema.index({ conversationId: 1, createdAt: 1, _id: 1 });

export const Message = mongoose.models.Message ?? mongoose.model("Message", messageSchema);
