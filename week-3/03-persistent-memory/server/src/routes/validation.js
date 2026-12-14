import { normalizeText } from "../tutor/normalizeText.js";

export const LIMITS = Object.freeze({
  conversationIdMax: 100,
  promptMax: 4000,
  titleMax: 100,
});

// 1–100 letters, digits, hyphens or underscores. UUIDs pass; spaces, dots and slashes don't.
// Shared with the Conversation model, so the API and the database accept the same ids.
export const CONVERSATION_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

const ID_RULE = "must be 1–100 characters using only letters, digits, hyphens or underscores.";
export const ID_FORMAT_ERROR = `conversationId ${ID_RULE}`;
export const URL_ID_ERROR = `The conversation id in the URL ${ID_RULE}`;

export function isValidConversationId(value) {
  return typeof value === "string" && CONVERSATION_ID_PATTERN.test(value);
}

function isPlainObject(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

/**
 * Checks a chat body before anything else happens.
 * Returns `{ value: { conversationId, prompt } }` with the prompt normalised
 * (trimmed, long runs of blank lines collapsed), or `{ error }`.
 */
export function parseChatBody(body) {
  if (!isPlainObject(body)) {
    return { error: "Send a JSON object with conversationId and prompt." };
  }

  const { conversationId, prompt } = body;
  if (conversationId === undefined || conversationId === null) return { error: "conversationId is required." };
  if (typeof conversationId !== "string") return { error: "conversationId must be a string." };
  if (!isValidConversationId(conversationId)) return { error: ID_FORMAT_ERROR };

  if (prompt === undefined || prompt === null) return { error: "prompt is required." };
  if (typeof prompt !== "string") return { error: "prompt must be a string." };
  const text = normalizeText(prompt);
  if (!text) return { error: "prompt must not be empty or whitespace only." };
  if (text.length > LIMITS.promptMax) {
    return { error: `prompt must be at most ${LIMITS.promptMax.toLocaleString("en-US")} characters.` };
  }

  return { value: { conversationId, prompt: text } };
}
