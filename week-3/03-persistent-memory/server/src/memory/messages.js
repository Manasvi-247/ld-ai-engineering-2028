import { LIMITS } from "../routes/validation.js";

// The stored message shape: { role, content }. Only user and assistant turns are
// stored; the system prompt is added by the controller on every call and never
// becomes part of a conversation's history.
export const ROLES = Object.freeze(["user", "assistant"]);

export const EMPTY_SUMMARY = Object.freeze({ summary: "", summarizedCount: 0 });

/** Checks one message before it is written, so a bad reply never reaches MongoDB. */
export function assertStorableMessage(message) {
  if (!ROLES.includes(message?.role)) {
    throw new TypeError(`role must be one of ${ROLES.join(", ")}.`);
  }
  if (typeof message.content !== "string" || !message.content.trim()) {
    throw new TypeError("content must be a non-empty string.");
  }
}

export function assertConversationId(conversationId) {
  if (typeof conversationId !== "string" || conversationId.length === 0) {
    throw new TypeError("conversationId must be a non-empty string.");
  }
}

/**
 * The conversation title: the first prompt on one line (whitespace collapsed),
 * cut to 100 characters. Cut by code point, so an emoji or accented letter at the
 * boundary is never split into an invalid half.
 */
export function makeTitle(prompt) {
  const text = String(prompt).replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, LIMITS.titleMax).join("");
}

/**
 * Checks the shape of a rolling-summary update. Whether it is newer than the
 * stored one, and still fits the stored history, is decided by the store.
 * `summarizedCount` covers the oldest messages, always whole user/assistant pairs.
 */
export function assertSummaryUpdate(update) {
  if (typeof update?.summary !== "string" || !update.summary.trim()) {
    throw new TypeError("summary must be a non-empty string.");
  }
  const { summarizedCount } = update;
  if (!Number.isInteger(summarizedCount) || summarizedCount <= 0 || summarizedCount % 2 !== 0) {
    throw new TypeError("summarizedCount must be a positive even integer (whole user/assistant pairs).");
  }
}
