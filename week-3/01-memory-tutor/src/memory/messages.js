// The stored message shape shared by every memory stage: { role, content }.
// Only user and assistant turns are stored; the system prompt is added by the
// controller on every call and never becomes part of a conversation's history.
export const ROLES = Object.freeze(["user", "assistant"]);

/** Checks one message and returns a frozen copy, so the stored entry can't be changed later. */
export function toStoredMessage(message) {
  if (!ROLES.includes(message?.role)) {
    throw new TypeError(`role must be one of ${ROLES.join(", ")}.`);
  }
  if (typeof message.content !== "string" || !message.content.trim()) {
    throw new TypeError("content must be a non-empty string.");
  }
  return Object.freeze({ role: message.role, content: message.content });
}

/**
 * Validates a whole batch before anything is stored, so a bad second message
 * never leaves the first one behind (a user turn without its reply).
 */
export function toStoredBatch(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new TypeError("messages must be a non-empty array.");
  }
  return messages.map(toStoredMessage);
}

/** Fresh plain objects for callers: changing them never changes the stored history. */
export function copyMessages(messages) {
  return messages.map(({ role, content }) => ({ role, content }));
}

export function assertConversationId(conversationId) {
  if (typeof conversationId !== "string" || conversationId.length === 0) {
    throw new TypeError("conversationId must be a non-empty string.");
  }
}

export const EMPTY_SUMMARY = Object.freeze({ summary: "", summarizedCount: 0 });

/**
 * Checks a rolling-summary update against the stored history. Returns the
 * frozen state to store, or null when the update must be ignored: it is not
 * newer than the stored one, or it no longer fits the history (for example
 * the conversation was cleared while the turn that produced it was running).
 * `summarizedCount` covers the oldest messages, always whole user/assistant pairs.
 */
export function acceptSummary(current, update, storedCount) {
  if (typeof update?.summary !== "string" || !update.summary.trim()) {
    throw new TypeError("summary must be a non-empty string.");
  }
  const { summarizedCount } = update;
  if (!Number.isInteger(summarizedCount) || summarizedCount <= 0 || summarizedCount % 2 !== 0) {
    throw new TypeError("summarizedCount must be a positive even integer (whole user/assistant pairs).");
  }
  if (summarizedCount <= current.summarizedCount || summarizedCount > storedCount) return null;
  return Object.freeze({ summary: update.summary, summarizedCount });
}
