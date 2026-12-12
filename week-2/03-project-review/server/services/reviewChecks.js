import { collapseWhitespace } from "./text.js";

// Precision checks run in JavaScript on the parsed model output. The model proposes; these
// rules decide what is kept. An answer that fails a hard check is retried once, then the
// request fails with 502 and nothing is saved.

export const NO_EVIDENCE_NOTE = "No supporting evidence was quoted from the submission.";

// Claims the reviewer cannot make: it only sees pasted text, so it never ran code or tests,
// never saw a repository, and never grades. Matched case-insensitively against the model's
// own wording (summary, observations, missing evidence, suggestions). Quotes are excluded
// because they are verbatim submission text, and so is anything the model puts inside
// double quotes, so it can still cite a claim the student made ("Tests all pass") to flag it.
export const BANNED_CLAIMS = [
  { label: "I ran", pattern: /\b(?:i|we) (?:have )?(?:ran|executed|tested)\b/i },
  { label: "after running", pattern: /\bafter running\b/i },
  { label: "tests pass", pattern: /\btests? (?:all )?pass(?:es|ed|ing)?\b/i },
  { label: "all tests", pattern: /\ball (?:the )?tests\b/i },
  { label: "executed the", pattern: /\bexecuted the\b/i },
  { label: "cloned", pattern: /\bcloned\b/i },
  { label: "the repository shows", pattern: /\bthe (?:repo|repository) (?:shows|contains|includes|has)\b/i },
  { label: "on GitHub", pattern: /\b(?:on|in|from) github\b/i },
  { label: "commit history", pattern: /\bcommit (?:history|log)\b/i },
  { label: "score of", pattern: /\bscores? of\b/i },
  { label: "grade:", pattern: /\bgrade\s*:/i },
  { label: "/10", pattern: /\b\d{1,2}(?:\.\d+)?\s*\/\s*10\b/ },
  { label: "out of 10", pattern: /\bout of (?:10|ten)\b/i },
  { label: "marks", pattern: /\bmarks\b/i },
];

const QUOTED_SPAN = /"[^"\n]*"|“[^”\n]*”/g;

export function findBannedClaim(text) {
  const own = String(text ?? "").replace(QUOTED_SPAN, " ");
  const hit = BANNED_CLAIMS.find(({ pattern }) => pattern.test(own));
  return hit ? hit.label : null;
}

function modelWording(structured) {
  const fields = [["summary", structured.summary]];
  for (const item of structured.criteria) {
    item.evidenceSeen.forEach((e, i) => fields.push([`${item.criterion}.evidenceSeen.${i}.observation`, e.observation]));
    item.missingEvidence.forEach((t, i) => fields.push([`${item.criterion}.missingEvidence.${i}`, t]));
    item.suggestions.forEach((t, i) => fields.push([`${item.criterion}.suggestions.${i}`, t]));
  }
  return fields;
}

export function checkBannedClaims(structured) {
  for (const [field, value] of modelWording(structured)) {
    const label = findBannedClaim(value);
    if (label) return { ok: false, reason: `banned claim "${label}" in ${field}` };
  }
  return { ok: true };
}

// Exactly the rubric's criteria, each once, returned in rubric order.
export function checkCriteria(criteria, rubricNames) {
  const byName = new Map();
  for (const item of criteria) {
    if (!rubricNames.includes(item.criterion)) return { ok: false, reason: `unknown criterion "${item.criterion}"` };
    if (byName.has(item.criterion)) return { ok: false, reason: `duplicate criterion "${item.criterion}"` };
    byName.set(item.criterion, item);
  }
  const missing = rubricNames.filter((name) => !byName.has(name));
  if (missing.length) return { ok: false, reason: `missing criteria: ${missing.join(", ")}` };
  return { ok: true, criteria: rubricNames.map((name) => byName.get(name)) };
}

export function quoteIsInSubmission(quote, { summary, codeExcerpt }) {
  const needle = collapseWhitespace(quote);
  if (!needle) return false;
  return collapseWhitespace(summary).includes(needle) || collapseWhitespace(codeExcerpt).includes(needle);
}

// Drops quotes that are not verbatim submission text. A criterion left without any quote
// cannot claim sufficient or partial evidence, so it is downgraded to insufficient. Every
// insufficient criterion states what is missing.
export function applyEvidenceRules(structured, submission) {
  let droppedQuotes = 0;
  const forcedInsufficient = [];

  const criteria = structured.criteria.map((item) => {
    const evidenceSeen = item.evidenceSeen.filter((e) => quoteIsInSubmission(e.quote, submission));
    droppedQuotes += item.evidenceSeen.length - evidenceSeen.length;

    let { evidenceLevel } = item;
    if (evidenceSeen.length === 0 && evidenceLevel !== "insufficient") {
      evidenceLevel = "insufficient";
      forcedInsufficient.push(item.criterion);
    }
    const missingEvidence =
      evidenceLevel === "insufficient" && item.missingEvidence.length === 0 ? [NO_EVIDENCE_NOTE] : item.missingEvidence;

    return { ...item, evidenceLevel, evidenceSeen, missingEvidence };
  });

  return { structured: { ...structured, criteria }, flags: { droppedQuotes, forcedInsufficient } };
}

// Hard checks first (wrong criteria, banned claims → invalid), then the evidence rules.
export function runReviewChecks(parsed, { rubricNames, submission }) {
  const coverage = checkCriteria(parsed.criteria, rubricNames);
  if (!coverage.ok) return coverage;

  const { structured, flags } = applyEvidenceRules({ summary: parsed.summary, criteria: coverage.criteria }, submission);

  const claims = checkBannedClaims(structured);
  if (!claims.ok) return claims;

  return { ok: true, structured, flags };
}
