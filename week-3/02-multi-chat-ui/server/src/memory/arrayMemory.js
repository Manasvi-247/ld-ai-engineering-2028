import { acceptSummary, assertConversationId, copyMessages, EMPTY_SUMMARY, toStoredBatch } from "./messages.js";

// Stage 2 — ONE module-level array for the whole process. Deliberately unsafe,
// kept only to demonstrate the problem: the array has no idea which
// conversation a message came from, so every conversation reads (and clears)
// everybody's history. It also grows for as long as the process runs.
const sharedHistory = [];
// The rolling summary of the shared array's oldest messages: shared as well.
let sharedSummary = EMPTY_SUMMARY;

/**
 * Every call returns a view over the same `sharedHistory` array; that is the
 * point of this stage. `conversationId` is accepted so the interface matches
 * the other stages, and ignored when reading, which is exactly the bug.
 */
export function createArrayMemory() {
  return Object.freeze({
    mode: "array",
    get(conversationId) {
      assertConversationId(conversationId);
      return copyMessages(sharedHistory);
    },
    append(conversationId, messages) {
      assertConversationId(conversationId);
      sharedHistory.push(...toStoredBatch(messages));
      return sharedHistory.length;
    },
    count(conversationId) {
      assertConversationId(conversationId);
      return sharedHistory.length;
    },
    getSummary(conversationId) {
      assertConversationId(conversationId);
      return { ...sharedSummary };
    },
    setSummary(conversationId, update) {
      assertConversationId(conversationId);
      const accepted = acceptSummary(sharedSummary, update, sharedHistory.length);
      if (accepted) sharedSummary = accepted;
      return Boolean(accepted);
    },
    // Clearing "one" conversation empties the array (and its summary) for every
    // conversation: there is nothing to tell one conversation's messages from another's.
    clear(conversationId) {
      assertConversationId(conversationId);
      const removed = sharedHistory.length;
      sharedHistory.length = 0;
      sharedSummary = EMPTY_SUMMARY;
      return removed;
    },
  });
}
