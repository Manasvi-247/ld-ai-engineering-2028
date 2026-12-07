import { SUPPORTED_TONES } from "../prompts/supportPrompt.js";

// Caps bound the size (and cost) of every model call.
export const MAX_CUSTOMER_NAME_LENGTH = 100;
export const MAX_COMPLAINT_LENGTH = 2000;

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkText(body, field, maxLength = Infinity) {
  const value = body[field];
  if (value === undefined || value === null) {
    return { error: `${field} is required.` };
  }
  if (typeof value !== "string") {
    return { error: `${field} must be a string.` };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { error: `${field} must not be blank.` };
  }
  if (trimmed.length > maxLength) {
    return { error: `${field} must be at most ${maxLength} characters.` };
  }
  return { value: trimmed };
}

function checkTone(body) {
  // No length cap needed: anything that is not an exact tone name is rejected.
  const result = checkText(body, "tone");
  if (result.error) {
    return result;
  }
  // Case and surrounding spaces are forgiven: "Friendly " means "friendly".
  const tone = result.value.toLowerCase();
  if (!SUPPORTED_TONES.includes(tone)) {
    return { error: `tone must be one of: ${SUPPORTED_TONES.join(", ")}.` };
  }
  return { value: tone };
}

/**
 * Validates and normalises a POST /support/reply body.
 *
 * @param {unknown} body
 * @returns {{ value: { customerName: string, complaint: string, tone: string } } | { error: string }}
 */
export function validateReplyRequest(body) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a JSON object with customerName, complaint and tone." };
  }

  const customerName = checkText(body, "customerName", MAX_CUSTOMER_NAME_LENGTH);
  if (customerName.error) {
    return customerName;
  }
  const complaint = checkText(body, "complaint", MAX_COMPLAINT_LENGTH);
  if (complaint.error) {
    return complaint;
  }
  const tone = checkTone(body);
  if (tone.error) {
    return tone;
  }

  return {
    value: {
      customerName: customerName.value,
      complaint: complaint.value,
      tone: tone.value,
    },
  };
}
