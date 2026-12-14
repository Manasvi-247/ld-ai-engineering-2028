import { selectHistoryWindow } from "./historyWindow.js";

/**
 * Decides what the tutor sends for this turn, given the stored history, the
 * stored rolling summary and the token-budget settings. Pure, so it is tested
 * on its own.
 *
 *   windowStart     first message inside the history window (whole pairs)
 *   summary.count   oldest messages already covered by the stored summary
 *   pending         messages between the two: out of the window, not summarised yet
 *
 * - Summary off or no window: send the window, as before.
 * - Fewer than `minBatch` pending: send the stored summary plus every message
 *   after it, so a message is never both unsent and unsummarised.
 * - `minBatch` or more pending: ask the summariser to fold them into the
 *   summary (`toSummarize`). If that call fails, the fallback is the stored
 *   summary plus every message after it, the same as the case above.
 */
export function planContext(history, storedSummary, { window, summary }) {
  const { omitted: windowStart } = selectHistoryWindow(history, window);
  if (!summary?.enabled || !window) {
    return { sendFrom: windowStart, summaryText: "", covered: 0, toSummarize: null };
  }

  const covered = Math.min(storedSummary.summarizedCount, windowStart);
  const fallback = { sendFrom: covered, summaryText: covered ? storedSummary.summary : "", covered };
  const pending = windowStart - covered;
  if (pending < summary.minBatch) return { ...fallback, toSummarize: null };

  return {
    ...fallback,
    toSummarize: {
      previous: covered ? storedSummary.summary : "",
      messages: history.slice(covered, windowStart),
      newCount: windowStart,
    },
  };
}
