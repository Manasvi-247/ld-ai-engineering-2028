// Prints document counts for the evidence screenshots: totals, then the five most
// recently updated conversations with their message counts. No message text and no
// connection string.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../src/db.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { consoleLogger, oneLine } from "../src/utils/logger.js";

const RECENT = 5;

if (!process.env.MONGO_URI?.trim()) {
  console.error("[db] Missing MONGO_URI in server/.env");
  process.exit(1);
}

try {
  await connectDB(process.env.MONGO_URI.trim(), consoleLogger);
  const [conversations, messages, recent] = await Promise.all([
    Conversation.countDocuments(),
    Message.countDocuments(),
    Conversation.find().sort({ updatedAt: -1, _id: 1 }).limit(RECENT).select({ title: 1, updatedAt: 1 }).lean(),
  ]);
  console.log(`[db] conversations ${conversations} · messages ${messages}`);
  for (const { _id, title, updatedAt } of recent) {
    const count = await Message.countDocuments({ conversationId: _id });
    console.log(`[db]   ${_id} · ${count} messages · updated ${updatedAt.toISOString()} · "${oneLine(title, 40)}"`);
  }
} catch (error) {
  console.error("[db] count failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
