// Turns a plain-text day-wise plan into rows for the planner sheet. Pure and tolerant:
// stray intro text, blank lines, bullets, Markdown bold and missing dates, hours or minutes
// are all accepted. If no "Day N" header is found the schedule is empty and the UI falls
// back to the raw text, which is always kept as the approved plan.

const MAX_DAY = 366;
// Same limits as the StudyPlan schedule schema, so a parsed plan always saves.
const MAX_ITEM_TEXT = 1000;
const MAX_MINUTES = 1440;
const HEADER = /^day\s+(\d{1,3})\b\s*(.*)$/i;
const ISO_DATE = /\b(\d{4}-\d{2}-\d{2})\b/;
const HOURS = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i;
const MINUTES_IN_PARENS = /\s*\(\s*(\d{1,4})\s*(?:m|min|mins|minute|minutes)\s*\)\s*$/i;
const MINUTES_TRAILING = /\s*[-–—,]\s*(\d{1,4})\s*(?:m|min|mins|minute|minutes)\s*$/i;
const LABEL = /^([A-Za-z][A-Za-z /&'-]{0,30}?)\s*:\s+(.+)$/;
const SUMMARY = /^total\b/i;

function cleanLine(line) {
  return line
    .replace(/\*\*|__/g, "")
    .replace(/^\s*(?:[-*•·]|\d+[.)])\s+/, "")
    .trim();
}

function parseHeader(match) {
  const day = Number(match[1]);
  const rest = match[2];
  const date = rest.match(ISO_DATE)?.[1] ?? null;
  const hoursMatch = rest.replace(ISO_DATE, " ").match(HOURS);
  return { day, date, hours: hoursMatch ? Number(hoursMatch[1]) : null };
}

export function parseItem(line) {
  let text = line;
  let minutes = null;
  const timed = text.match(MINUTES_IN_PARENS) ?? text.match(MINUTES_TRAILING);
  if (timed) {
    minutes = Number(timed[1]) <= MAX_MINUTES ? Number(timed[1]) : null;
    text = text.slice(0, timed.index).trim();
  }
  const labelled = text.match(LABEL);
  if (labelled) return { label: labelled[1].trim(), text: labelled[2].trim().slice(0, MAX_ITEM_TEXT), minutes };
  return { label: null, text: text.slice(0, MAX_ITEM_TEXT), minutes };
}

// Fills a missing date or hours from the server's own day list and the goal's daily hours.
export function parsePlanSchedule(text, { dayDates = [], hoursPerDay = null } = {}) {
  if (typeof text !== "string") return [];
  const byDay = new Map();
  let current = null;

  for (const raw of text.split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line) continue;

    const header = line.match(HEADER);
    if (header) {
      const parsed = parseHeader(header);
      if (parsed.day < 1 || parsed.day > MAX_DAY) {
        current = null;
        continue;
      }
      // A repeated "Day 2" header continues the same day rather than adding a second row.
      current = byDay.get(parsed.day) ?? { day: parsed.day, date: null, hours: null, items: [] };
      current.date ??= parsed.date;
      current.hours ??= parsed.hours;
      byDay.set(parsed.day, current);
      continue;
    }

    if (!current || SUMMARY.test(line)) continue;
    const item = parseItem(line);
    if (item.text) current.items.push(item);
  }

  return [...byDay.values()]
    .sort((a, b) => a.day - b.day)
    .map((entry) => ({
      ...entry,
      date: entry.date ?? dayDates[entry.day - 1] ?? null,
      hours: entry.hours ?? hoursPerDay,
    }));
}
