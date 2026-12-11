// Pure parsers for model text. They tolerate the usual drift (Markdown bold, bullets,
// headings, an introduction line, extra blank lines) but never guess: if the text does not
// hold what the format promised, they return { ok: false, reason } and nothing is saved.

export const MAX_MODEL_TEXT = 20_000;
export const MAX_QUESTION = 1000;
const MAX_TOPIC = 60;
const MAX_ITEMS = 12;
const MAX_ITEM = 500;
const MAX_REASONING = 2000;
const MAX_IMPROVEMENT = 1000;
const MIN_QUESTION = 5;

function cleanLine(line) {
  return line
    .replace(/\*\*|__/g, "")
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(/`{3,}.*$/, "")
    .trim();
}

function usableText(text) {
  return typeof text === "string" && text.trim() !== "" && text.length <= MAX_MODEL_TEXT;
}

// "1. Question [Topic]", also "1) …", "Q1: …", "Question 1 - …", "- 1. …".
const NUMBERED = /^(?:[-*•]\s*)?(?:q(?:uestion)?\s*)?(\d{1,2})\s*[.):\-–]\s*(.+)$/i;
// "[Topic]" or "(Topic: X)" at the end. The topic needs a space before it, so code such as
// arr[i] is not a topic, and plain parentheses like "(with examples)" stay in the question.
const TRAILING_TOPIC = /\s(?:\[\s*(?:topic\s*:\s*)?([^[\]]{1,60}?)\s*\]|\(\s*topic\s*:\s*([^()]{1,60}?)\s*\))\s*$/i;

function splitTopic(text) {
  const match = text.match(TRAILING_TOPIC);
  if (!match) return { text, topic: null };
  const topic = (match[1] ?? match[2]).trim().slice(0, MAX_TOPIC);
  return { text: text.slice(0, match.index).trim(), topic: topic || null };
}

export function parseQuestions(text, expectedCount) {
  if (!usableText(text)) return { ok: false, reason: "empty or oversized text" };

  const found = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line) {
      current = null;
      continue;
    }
    const match = line.match(NUMBERED);
    if (match) {
      current = { body: match[2].trim() };
      found.push(current);
    } else if (current) {
      // A wrapped question continues on the next line; text after a blank line does not.
      current.body = `${current.body} ${line}`;
    }
  }

  const questions = found
    .map(({ body }) => splitTopic(body.replace(/\s+/g, " ")))
    .filter((q) => q.text.length >= MIN_QUESTION)
    .map((q, index) => ({ number: index + 1, text: q.text.slice(0, MAX_QUESTION), topic: q.topic }));

  if (questions.length !== expectedCount) {
    return { ok: false, reason: `expected ${expectedCount}, got ${questions.length}` };
  }
  return { ok: true, questions };
}

const SECTION_LABELS = [
  ["verdict", /^verdict\b/i],
  ["correctPoints", /^(?:correct|strong)\s+points?\b/i],
  ["missingConcepts", /^missing\s+(?:concepts?|points?)\b/i],
  ["reasoning", /^reasoning\b/i],
  ["improvement", /^(?:one\s+)?(?:concrete\s+)?improvement\b/i],
];

function matchLabel(line) {
  for (const [key, pattern] of SECTION_LABELS) {
    const match = line.match(pattern);
    if (!match) continue;
    const rest = line.slice(match[0].length);
    // A label is followed by ":" / "-" / end of line; "Reasoning is…" in prose is not a label.
    const inline = rest.match(/^\s*(?:[:\-–]\s*|$)(.*)$/);
    if (inline) return { key, inline: inline[1].trim() };
  }
  return null;
}

export function normaliseVerdict(value) {
  const text = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^(partially|partly|partial|mostly|somewhat)\b/.test(text)) return "Partially correct";
  if (/^(incorrect|not correct|wrong)\b/.test(text)) return "Incorrect";
  if (/^correct\b/.test(text)) return "Correct";
  return null;
}

const BULLET = /^(?:[-*•]|\d{1,2}[.)])\s+/;
const NONE = /^(?:none|n\/a|nothing|no (?:missing )?(?:concepts?|points?))\.?$/i;

function toItems(lines) {
  return lines
    .map((line) => line.replace(BULLET, "").trim())
    .filter((line) => line && !NONE.test(line))
    .slice(0, MAX_ITEMS)
    .map((line) => line.slice(0, MAX_ITEM));
}

function toParagraph(lines, max) {
  return lines.map((line) => line.replace(BULLET, "").trim()).filter(Boolean).join(" ").slice(0, max);
}

export function parseFeedback(text) {
  if (!usableText(text)) return { ok: false, reason: "empty or oversized text" };

  const buckets = {};
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line) continue;
    const label = matchLabel(line.replace(BULLET, ""));
    if (label && !(label.key in buckets)) {
      current = label.key;
      buckets[current] = label.inline ? [label.inline] : [];
    } else if (current) {
      buckets[current].push(line);
    }
  }

  const verdict = normaliseVerdict(buckets.verdict?.[0]);
  if (!verdict) return { ok: false, reason: buckets.verdict ? "unknown verdict" : "no verdict" };

  const improvement = toParagraph(buckets.improvement ?? [], MAX_IMPROVEMENT);
  if (!improvement) return { ok: false, reason: "no improvement" };

  return {
    ok: true,
    sections: {
      verdict,
      correctPoints: toItems(buckets.correctPoints ?? []),
      missingConcepts: toItems(buckets.missingConcepts ?? []),
      reasoning: toParagraph(buckets.reasoning ?? [], MAX_REASONING),
      improvement,
    },
  };
}
