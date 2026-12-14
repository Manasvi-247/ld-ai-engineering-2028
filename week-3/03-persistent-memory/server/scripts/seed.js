// Seeds two synthetic conversations. Idempotent: it empties this assignment's two
// collections first, so every run starts from the same known state. It only ever
// touches the database named in MONGO_URI, and prints that name, never the URI.
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../src/db.js";
import { createConversationStore } from "../src/memory/conversationStore.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { consoleLogger } from "../src/utils/logger.js";
import { SEED_CONVERSATIONS } from "./seedData.js";

if (!process.env.MONGO_URI?.trim()) {
  console.error("[seed] Missing MONGO_URI in server/.env");
  process.exit(1);
}

// Each seeded turn is one minute after the previous one, so the list order is
// predictable: the last seeded conversation is the most recent.
const STEP_MS = 60_000;
let tick = Date.now() - 60 * STEP_MS;
const store = createConversationStore({ clock: () => new Date((tick += STEP_MS)) });

try {
  await connectDB(process.env.MONGO_URI.trim(), consoleLogger);
  await Promise.all([Conversation, Message].map((Model) => Model.deleteMany({})));
  await Promise.all([Conversation, Message].map((Model) => Model.syncIndexes()));

  for (const { id, turns } of SEED_CONVERSATIONS) {
    for (const [prompt, reply] of turns) await store.appendTurn(id, prompt, reply);
    const count = await Message.countDocuments({ conversationId: id });
    console.log(`[seed] conv=${id} "${turns[0][0]}" · ${count} messages`);
  }

  const [conversations, messages] = await Promise.all([Conversation.countDocuments(), Message.countDocuments()]);
  console.log(`[db] counts · conversations ${conversations} · messages ${messages}`);
} catch (error) {
  console.error("[seed] failed:", error.name);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
