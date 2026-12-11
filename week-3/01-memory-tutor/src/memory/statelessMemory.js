import { assertConversationId, EMPTY_SUMMARY, toStoredBatch } from "./messages.js";

/**
 * Stage 1 — stateless. Nothing is remembered: every request reaches the model
 * as the system prompt plus the current prompt only, so a follow-up such as
 * "Which language do I prefer?" has nothing to refer back to.
 *
 * It still validates its input, so the controller can treat all three stages
 * the same way and a bug in the controller fails here too.
 */
export function createStatelessMemory() {
  return Object.freeze({
    mode: "stateless",
    get(conversationId) {
      assertConversationId(conversationId);
      return [];
    },
    append(conversationId, messages) {
      assertConversationId(conversationId);
      toStoredBatch(messages);
      return 0;
    },
    count(conversationId) {
      assertConversationId(conversationId);
      return 0;
    },
    getSummary(conversationId) {
      assertConversationId(conversationId);
      return { ...EMPTY_SUMMARY };
    },
    setSummary(conversationId) {
      assertConversationId(conversationId);
      return false;
    },
    clear(conversationId) {
      assertConversationId(conversationId);
      return 0;
    },
  });
}
