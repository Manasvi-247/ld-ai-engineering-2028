import { SECTIONS } from "../prompts/outputFormat.js";

/**
 * Checks that an answer has every required section and a roadmap that covers
 * exactly the requested number of weeks. Matching is tolerant of formatting
 * (`## Heading`, `**Heading**`, any case) because models vary in markup.
 */

const HEADING_PREFIX = String.raw`^[ \t]{0,3}(?:#{1,6}[ \t]*)?(?:\*\*|__)?[ \t]*`;

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Matches a line that starts with the heading's key words. A trailing
 * parenthetical such as "(observed in sources)" is optional.
 */
function headingPattern(title) {
  const keyWords = title.replace(/\s*\(.*\)$/, "");
  return new RegExp(`${HEADING_PREFIX}${escapeRegExp(keyWords)}`, "im");
}

/** "Week 3", "Weeks 5-8", "Weeks 5–8", "Weeks 5 to 8" at the start of a line. */
const WEEK_HEADING = new RegExp(
  `${HEADING_PREFIX}Weeks?[ \\t]+(\\d{1,2})(?:[ \\t]*(?:-|–|—|to)[ \\t]*(\\d{1,2}))?`,
  "gim",
);

/** A top-level (##) heading, used to find where the roadmap section ends. */
const NEXT_SECTION = /^[ \t]{0,3}#{1,2}[ \t]+\S/m;

/** The roadmap section's text: from its heading to the next top-level heading. */
export function roadmapSection(text) {
  const start = text.search(headingPattern(SECTIONS.roadmap));
  if (start === -1) {
    return "";
  }
  const afterHeading = text.indexOf("\n", start);
  if (afterHeading === -1) {
    return "";
  }
  const body = text.slice(afterHeading + 1);
  const end = body.search(NEXT_SECTION);
  return end === -1 ? body : body.slice(0, end);
}

/**
 * Lists the weeks covered by the roadmap headings, sorted. Duplicates are kept
 * so that a week covered twice is detected.
 */
export function roadmapWeeks(text) {
  const weeks = [];
  for (const match of roadmapSection(text).matchAll(WEEK_HEADING)) {
    const first = Number(match[1]);
    const last = match[2] === undefined ? first : Number(match[2]);
    for (let week = first; week <= last; week += 1) {
      weeks.push(week);
    }
  }
  return weeks.sort((a, b) => a - b);
}

/** True when `weeks` is exactly 1..expected, each once. */
function coversExactly(weeks, expected) {
  return weeks.length === expected && weeks.every((week, index) => week === index + 1);
}

/**
 * @returns {{ ok: boolean, missingSections: string[], weeksOk: boolean,
 *   weeksFound: number, problems: string[] }}
 */
export function checkStructure(text, expectedWeeks) {
  const missingSections = Object.values(SECTIONS).filter((title) => !headingPattern(title).test(text));
  const weeks = roadmapWeeks(text);
  const weeksOk = coversExactly(weeks, expectedWeeks);

  const problems = missingSections.map((title) => `missing section "${title}"`);
  if (!weeksOk) {
    problems.push(`roadmap must cover weeks 1-${expectedWeeks} exactly once (found ${weeks.length} week entries)`);
  }

  return {
    ok: problems.length === 0,
    missingSections,
    weeksOk,
    weeksFound: weeks.length,
    problems,
  };
}
