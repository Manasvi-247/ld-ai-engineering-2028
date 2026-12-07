/**
 * Request validation for POST /interview/evaluate.
 * Runs before any model call so invalid input never costs a request.
 */

/** Maximum trimmed length per field, to keep prompts (and cost) bounded. */
export const FIELD_LIMITS = Object.freeze({
  topic: 100,
  difficulty: 50,
  question: 1000,
  candidateAnswer: 5000,
  referenceAnswer: 5000,
});

const REQUIRED_FIELDS = Object.freeze(["topic", "difficulty", "question", "candidateAnswer"]);

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns an error message for one string field, or null when it is valid. */
function checkStringField(name, value) {
  if (value === undefined || value === null) {
    return `"${name}" is required.`;
  }
  if (typeof value !== "string") {
    return `"${name}" must be a string.`;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return `"${name}" must not be empty or whitespace only.`;
  }
  if (trimmed.length > FIELD_LIMITS[name]) {
    return `"${name}" must be at most ${FIELD_LIMITS[name]} characters.`;
  }
  return null;
}

/**
 * Validates and normalises the request body.
 * @returns {{ error: string } | { value: object }} trimmed fields on success.
 *   `referenceAnswer` is included only when the client sent it.
 */
export function validateEvaluationRequest(body) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a JSON object." };
  }

  for (const name of REQUIRED_FIELDS) {
    const error = checkStringField(name, body[name]);
    if (error) {
      return { error };
    }
  }

  const value = Object.fromEntries(REQUIRED_FIELDS.map((name) => [name, body[name].trim()]));

  // Optional bonus field: absent is fine, but if sent it must be a valid string.
  if (Object.hasOwn(body, "referenceAnswer")) {
    const error = checkStringField("referenceAnswer", body.referenceAnswer);
    if (error) {
      return { error };
    }
    value.referenceAnswer = body.referenceAnswer.trim();
  }

  return { value };
}
