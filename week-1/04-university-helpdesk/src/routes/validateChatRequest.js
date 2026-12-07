import { LIMITS } from "../limits.js";

/**
 * Request validation for POST /helpdesk/chat.
 * Runs before any model call so invalid input never costs a request.
 */

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns an error message for the prompt, or null when it is valid. */
export function checkPrompt(value, maxLength = LIMITS.MAX_PROMPT_LENGTH) {
  if (value === undefined || value === null) {
    return `"prompt" is required.`;
  }
  if (typeof value !== "string") {
    return `"prompt" must be a string.`;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return `"prompt" must not be empty or whitespace only.`;
  }
  if (trimmed.length > maxLength) {
    return `"prompt" must be at most ${maxLength} characters.`;
  }
  return null;
}

/**
 * Validates and normalises the request body.
 * @returns {{ error: string } | { value: { prompt: string } }} The prompt is
 *   trimmed; unknown fields are dropped.
 */
export function validateChatRequest(body) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a JSON object." };
  }
  const error = checkPrompt(body.prompt);
  if (error) {
    return { error };
  }
  return { value: { prompt: body.prompt.trim() } };
}
