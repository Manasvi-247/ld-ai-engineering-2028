/**
 * Returns the trimmed text of an AI message.
 *
 * `AIMessage.text` joins only the text blocks, so it works whether `content`
 * is a plain string or an array of content parts (and skips non-text parts
 * such as reasoning blocks). Anything else yields an empty string.
 */
export function extractText(message) {
  const text = message?.text;
  return typeof text === "string" ? text.trim() : "";
}
