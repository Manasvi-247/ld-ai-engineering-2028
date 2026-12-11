const FENCE = /^\s*(```|~~~)/;
const BLANK = /^\s*$/;
// Runs of this many blank lines or more become a single blank line.
const MAX_BLANK_RUN = 2;

/**
 * Trims the text and collapses runs of 3+ blank lines (outside fenced code blocks)
 * to one blank line. Only blank lines are touched: indentation and every line
 * inside ``` or ~~~ fences stay exactly as written.
 */
export function normalizeText(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const kept = [];
  let inFence = false;
  let blankRun = [];

  const flushBlanks = () => {
    kept.push(...(blankRun.length > MAX_BLANK_RUN ? [""] : blankRun));
    blankRun = [];
  };

  for (const line of lines) {
    if (!inFence && BLANK.test(line)) {
      blankRun.push(line);
      continue;
    }
    flushBlanks();
    if (FENCE.test(line)) inFence = !inFence;
    kept.push(line);
  }
  flushBlanks();
  return kept.join("\n").trim();
}
