import { CONFIRMATION_ID_PATTERN } from "../expenses/pendingChanges.js";
import { LIMITS } from "../limits.js";

/**
 * Request validation for POST /expenses/chat.
 * Runs before any model call so invalid input never costs a request.
 *
 * A body carries exactly one of:
 * - `prompt`: a question for the assistant
 * - `confirmExpense`: the confirmation id add_expense returned, to apply that
 *   pending expense (no model call at all)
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

/** Returns an error message for a confirmation id, or null when it is well formed. */
export function checkConfirmationId(value) {
  if (typeof value !== "string") {
    return `"confirmExpense" must be a string.`;
  }
  if (!CONFIRMATION_ID_PATTERN.test(value.trim())) {
    return `"confirmExpense" must be a confirmation id such as "exp_1a2b3c4d".`;
  }
  return null;
}

/**
 * Validates and normalises the request body.
 * @returns {{ error: string }
 *   | { value: { prompt: string } }
 *   | { value: { confirmationId: string } }} Strings are trimmed; unknown fields are dropped.
 */
export function validateChatRequest(body) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a JSON object." };
  }

  if (body.confirmExpense !== undefined) {
    if (body.prompt !== undefined) {
      return { error: `Send either "prompt" or "confirmExpense", not both.` };
    }
    const error = checkConfirmationId(body.confirmExpense);
    return error ? { error } : { value: { confirmationId: body.confirmExpense.trim() } };
  }

  const error = checkPrompt(body.prompt);
  if (error) {
    return { error };
  }
  return { value: { prompt: body.prompt.trim() } };
}
