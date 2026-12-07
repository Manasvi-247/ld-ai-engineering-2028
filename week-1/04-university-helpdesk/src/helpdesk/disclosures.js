import { TOPIC_NAMES } from "../tools/lookup.js";

/** "a, b and c" */
function listOf(items) {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items.join("");
}

/**
 * Fixed, code-written reply used when the agent did not look anything up, even
 * after a retry. It makes no university claim, so nothing unverified reaches
 * the student.
 */
export function unverifiedResponse(topics = TOPIC_NAMES) {
  return (
    "I couldn't verify this against the university records, so I can't give a reliable answer. " +
    `I can answer questions about: ${listOf(topics)}. ` +
    "For anything else, please contact the university administration."
  );
}
