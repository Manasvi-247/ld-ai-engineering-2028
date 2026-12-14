import mongoose from "mongoose";
import { Conversation } from "../models/Conversation.js";
import { Message } from "../models/Message.js";
import { assertConversationId, assertStorableMessage, assertSummaryUpdate, EMPTY_SUMMARY, makeTitle } from "./messages.js";

// Chronological order with a deterministic tie-breaker: two messages with the same
// createdAt come back in _id order. Matches the { conversationId, createdAt, _id } index.
const CHRONOLOGICAL = Object.freeze({ createdAt: 1, _id: 1 });
const ROLE_AND_CONTENT = Object.freeze({ role: 1, content: 1, _id: 0 });

/**
 * Thrown when the reply was generated but the turn could not be saved. A turn is
 * two separate writes (conversation metadata, then the two messages), not one
 * transaction, so `stage` says which write failed and the flags say what the
 * best-effort cleanup managed to undo. The controller turns it into a 500.
 */
export class TurnWriteError extends Error {
  constructor(stage, cause, { conversationCreated = false, messagesRemoved = null, conversationRemoved = null } = {}) {
    super(`Saving the turn failed at the ${stage} write.`, { cause });
    this.name = "TurnWriteError";
    this.stage = stage;
    this.conversationCreated = conversationCreated;
    this.messagesRemoved = messagesRemoved;
    this.conversationRemoved = conversationRemoved;
  }
}

/** Runs a cleanup step without letting its own failure hide the original error. */
async function attempt(step) {
  try {
    await step();
    return true;
  } catch {
    return false;
  }
}

/**
 * MongoDB-backed conversation history. Every method is async and talks to the
 * Conversation and Message collections; nothing is cached in the process, so a
 * restarted server (or a second instance) sees exactly what is stored.
 *
 * `clock` returns the Date used for a turn's timestamps; tests pass a fixed or
 * repeating clock to check ordering when timestamps are equal.
 */
export function createConversationStore({ clock = () => new Date() } = {}) {
  // The clock can repeat a millisecond or step back (NTP), so each turn in this
  // process gets a later timestamp than the previous one: turns never share one.
  let lastTurnAt = 0;

  /** This conversation's messages only, oldest first, as plain { role, content } objects. */
  async function getHistory(conversationId) {
    assertConversationId(conversationId);
    const docs = await Message.find({ conversationId }).sort(CHRONOLOGICAL).select(ROLE_AND_CONTENT).lean();
    // lean() already returns plain objects; mapping fixes the exact shape the model input expects.
    return docs.map(({ role, content }) => ({ role, content }));
  }

  async function getSummary(conversationId) {
    assertConversationId(conversationId);
    const doc = await Conversation.findById(conversationId).select({ summary: 1, summarizedCount: 1, _id: 0 }).lean();
    return { summary: doc?.summary ?? EMPTY_SUMMARY.summary, summarizedCount: doc?.summarizedCount ?? EMPTY_SUMMARY.summarizedCount };
  }

  /**
   * Saves one successful turn, called only after the model returned a non-empty reply:
   *   (a) upsert the conversation: title, summary fields and createdAt only on insert
   *       ($setOnInsert), updatedAt on every turn ($set);
   *   (b) insert the user and the assistant message, the user one 1 ms earlier so the
   *       pair can never sort the wrong way round.
   * Not atomic. If (b) fails after (a), this turn's messages are removed (an ordered
   * insert can stop after the first one) and a conversation created by this very turn
   * is removed again if it holds no messages; both steps are best effort. Either way a
   * TurnWriteError is thrown, so the caller never reports success.
   */
  async function appendTurn(conversationId, prompt, reply) {
    assertConversationId(conversationId);
    const user = { role: "user", content: prompt };
    const assistant = { role: "assistant", content: reply };
    assertStorableMessage(user);
    assertStorableMessage(assistant);

    lastTurnAt = Math.max(clock().getTime(), lastTurnAt + 2);
    const userAt = new Date(lastTurnAt);
    const assistantAt = new Date(lastTurnAt + 1);

    let conversationCreated;
    try {
      const result = await Conversation.updateOne(
        { _id: conversationId },
        {
          $setOnInsert: { title: makeTitle(prompt), summary: "", summarizedCount: 0, createdAt: userAt },
          $set: { updatedAt: assistantAt },
        },
        // Timestamps are set explicitly above, so Mongoose must not add its own.
        { upsert: true, timestamps: false },
      );
      conversationCreated = result.upsertedCount === 1;
    } catch (error) {
      throw new TurnWriteError("metadata", error);
    }

    // Ids are generated here so a failed insert can be undone by id.
    const docs = [
      { _id: new mongoose.Types.ObjectId(), conversationId, ...user, createdAt: userAt, updatedAt: userAt },
      { _id: new mongoose.Types.ObjectId(), conversationId, ...assistant, createdAt: assistantAt, updatedAt: assistantAt },
    ];
    try {
      await Message.insertMany(docs, { ordered: true });
    } catch (error) {
      const messagesRemoved = await attempt(() => Message.deleteMany({ _id: { $in: docs.map((doc) => doc._id) } }));
      let conversationRemoved = null;
      if (conversationCreated) {
        conversationRemoved = await attempt(async () => {
          if ((await Message.countDocuments({ conversationId })) > 0) throw new Error("conversation has messages");
          await Conversation.deleteOne({ _id: conversationId });
        });
      }
      throw new TurnWriteError("messages", error, { conversationCreated, messagesRemoved, conversationRemoved });
    }

    // Only for the log line: the turn is already saved, so a failed count is not an error.
    const messageCount = await Message.countDocuments({ conversationId }).catch(() => null);
    return { conversationCreated, messageCount };
  }

  /**
   * Stores a newer rolling summary. Ignored (returns false) when it is not newer than
   * the stored one or covers more messages than are stored (the conversation was
   * deleted while the turn that produced it was running). The filter makes the
   * "never decreases" rule part of the update itself.
   */
  async function setSummary(conversationId, update) {
    assertConversationId(conversationId);
    assertSummaryUpdate(update);
    const stored = await Message.countDocuments({ conversationId });
    if (update.summarizedCount > stored) return false;
    const result = await Conversation.updateOne(
      { _id: conversationId, summarizedCount: { $lt: update.summarizedCount } },
      { $set: { summary: update.summary, summarizedCount: update.summarizedCount } },
      // A summary is not new activity: updatedAt (the list order) is left alone.
      { timestamps: false },
    );
    return result.modifiedCount === 1;
  }

  /**
   * Deletes the messages first, then the conversation. If the second step fails the
   * conversation is left with fewer messages, never messages without a conversation
   * (which no list would show). Idempotent: an unknown id deletes nothing.
   */
  async function deleteConversation(conversationId) {
    assertConversationId(conversationId);
    const messages = await Message.deleteMany({ conversationId });
    const conversation = await Conversation.deleteOne({ _id: conversationId });
    return { messages: messages.deletedCount, conversation: conversation.deletedCount === 1 };
  }

  /** Every conversation, most recently updated first, with only the fields the list needs. */
  async function listConversations() {
    const docs = await Conversation.find().sort({ updatedAt: -1, _id: 1 }).select({ title: 1, updatedAt: 1 }).lean();
    return docs.map(({ _id, title, updatedAt }) => ({ id: _id, title, updatedAt }));
  }

  /** null for an unknown conversation; otherwise its messages, oldest first. */
  async function getMessages(conversationId) {
    assertConversationId(conversationId);
    if (!(await Conversation.exists({ _id: conversationId }))) return null;
    return getHistory(conversationId);
  }

  return Object.freeze({
    getHistory,
    getSummary,
    appendTurn,
    setSummary,
    deleteConversation,
    listConversations,
    getMessages,
  });
}
