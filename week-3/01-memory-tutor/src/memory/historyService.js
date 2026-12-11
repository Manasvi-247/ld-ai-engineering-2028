import { acceptSummary, assertConversationId, copyMessages, EMPTY_SUMMARY, toStoredBatch } from "./messages.js";

/**
 * Stage 3 — a Map keyed by conversationId. Each conversation has its own entry
 * inside the service: its full message list plus a rolling summary of its
 * oldest messages. Callers only ever receive copies, so nothing outside this
 * module can push to, reorder or empty another conversation's history.
 *
 * Unseen IDs: reading an ID that has never been used returns an empty history
 * and does NOT create an entry. The entry is created by the first successful
 * append, so failed or invalid requests never add keys to the Map.
 *
 * The Map lives in this process's memory: a restart starts with an empty Map.
 */
export function createHistoryService() {
  // conversationId → { messages: frozen { role, content }[], summary: { summary, summarizedCount } }
  const conversations = new Map();

  return Object.freeze({
    mode: "map",
    get(conversationId) {
      assertConversationId(conversationId);
      return copyMessages(conversations.get(conversationId)?.messages ?? []);
    },
    has(conversationId) {
      assertConversationId(conversationId);
      return conversations.has(conversationId);
    },
    count(conversationId) {
      assertConversationId(conversationId);
      return conversations.get(conversationId)?.messages.length ?? 0;
    },
    append(conversationId, messages) {
      assertConversationId(conversationId);
      const stored = toStoredBatch(messages);
      if (!conversations.has(conversationId)) {
        conversations.set(conversationId, { messages: [], summary: EMPTY_SUMMARY });
      }
      const entry = conversations.get(conversationId);
      entry.messages.push(...stored);
      return entry.messages.length;
    },
    getSummary(conversationId) {
      assertConversationId(conversationId);
      return { ...(conversations.get(conversationId)?.summary ?? EMPTY_SUMMARY) };
    },
    /** Stores a newer rolling summary. Returns false (and changes nothing) for a stale or unknown one. */
    setSummary(conversationId, update) {
      assertConversationId(conversationId);
      const entry = conversations.get(conversationId);
      const accepted = acceptSummary(entry?.summary ?? EMPTY_SUMMARY, update, entry?.messages.length ?? 0);
      if (accepted) entry.summary = accepted;
      return Boolean(accepted);
    },
    /** Removes the messages and the summary of one conversation. */
    clear(conversationId) {
      assertConversationId(conversationId);
      const removed = conversations.get(conversationId)?.messages.length ?? 0;
      conversations.delete(conversationId);
      return removed;
    },
    /** Number of conversations with at least one stored turn. */
    get size() {
      return conversations.size;
    },
  });
}
