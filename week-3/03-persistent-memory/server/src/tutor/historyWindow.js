/**
 * Chooses which stored messages are sent to the model. Storage always keeps the
 * full history; only the model input is limited, to the latest `windowSize`
 * messages (0 = no limit). The window never starts with an assistant message,
 * so a user/assistant pair is never split.
 */
export function selectHistoryWindow(history, windowSize) {
  if (!windowSize || history.length <= windowSize) {
    return { sent: history, omitted: 0 };
  }
  let start = history.length - windowSize;
  while (start < history.length && history[start].role !== "user") start += 1;
  return { sent: history.slice(start), omitted: start };
}
