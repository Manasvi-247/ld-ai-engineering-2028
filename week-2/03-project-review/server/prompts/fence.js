// Untrusted text is placed between tags such as <submission_summary>…</submission_summary>.
// Any of those delimiter tags typed inside the text are neutralised, so a submission cannot
// close the fence early and continue as if it were the application. Other markup (JSX in a
// code excerpt, for example) is left exactly as written.
export const FENCE_TAGS = ["project_name", "submission_summary", "code_excerpt"];

const DELIMITER = new RegExp(`<\\s*(/?)\\s*(${FENCE_TAGS.join("|")})\\b[^>]*>`, "gi");

export function neutraliseDelimiters(text) {
  return String(text).replace(DELIMITER, (match, slash, tag) => `[${slash}${tag.toLowerCase()}]`);
}

export function fence(tag, text) {
  return `<${tag}>\n${neutraliseDelimiters(text)}\n</${tag}>`;
}
