// Untrusted text is placed between tags such as <candidate_answer>…</candidate_answer>.
// Any of those delimiter tags typed inside the text are neutralised, so a candidate cannot
// close the fence early and continue as if they were the application. Other markup (for
// example <div> in a coding answer) is left as written.
export const FENCE_TAGS = ["candidate_profile", "interview_question", "candidate_answer"];

const DELIMITER = new RegExp(`<\\s*(/?)\\s*(${FENCE_TAGS.join("|")})\\b[^>]*>`, "gi");

export function neutraliseDelimiters(text) {
  return String(text).replace(DELIMITER, (match, slash, tag) => `[${slash}${tag.toLowerCase()}]`);
}

export function fence(tag, text) {
  return `<${tag}>\n${neutraliseDelimiters(text)}\n</${tag}>`;
}

// Profile fields go in as JSON so each value stays a literal string.
export function profileData(profile) {
  return JSON.stringify(
    { role: profile.role, experienceLevel: profile.experienceLevel, topics: [...profile.topics] },
    null,
    2,
  );
}
