// Whitespace clean-up applied to submission text before it goes into the prompt: fewer
// tokens, same meaning. Indentation inside lines is kept because it matters in code.
export function normaliseForPrompt(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// For comparing a quote with the submission: every run of whitespace becomes one space, so
// a quote that wraps or re-indents a line still matches. Case and punctuation must match.
export function collapseWhitespace(text) {
  return String(text ?? "").replace(/\s+/g, " ").trim();
}
