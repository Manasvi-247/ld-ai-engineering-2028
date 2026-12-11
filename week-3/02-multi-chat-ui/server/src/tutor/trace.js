import { oneLine, plural } from "../utils/logger.js";

export const PREVIEW_LENGTH = 50;
// Long windows would make one trace line unreadable; older sent messages are counted, not previewed.
export const MAX_TRACED_HISTORY = 6;

const LABELS = Object.freeze({ human: "user", ai: "assistant" });

function preview(text) {
  return JSON.stringify(oneLine(text, PREVIEW_LENGTH));
}

/**
 * One line describing exactly what the model receives, for the terminal:
 *   [system] tutor prompt | … 4 earlier messages not sent (window 12) | [user] "…" | [assistant] "…" | [user*] "…"
 * `[user*]` marks the current prompt. Only short previews are printed, never
 * whole messages, and the system prompt is named rather than printed.
 * `notSent` is how many stored messages the history window left out.
 */
export function describeModelInput(messages, { notSent = 0, window = 0, summarized = 0 } = {}) {
  const [, ...rest] = messages;
  const current = rest.pop();
  // A second system message, when present, is the rolling summary of older turns.
  const summary = rest[0]?.type === "system" ? rest.shift() : null;
  const hidden = Math.max(0, rest.length - MAX_TRACED_HISTORY);
  const shown = rest.slice(hidden);

  const parts = ["[system] tutor prompt"];
  if (summary) {
    const text = summary.content.slice(summary.content.indexOf("\n") + 1);
    parts.push(`[summary] ${preview(text)} (covers ${plural(summarized, "earlier message")})`);
  }
  const dropped = notSent - (summary ? summarized : 0);
  if (dropped > 0) parts.push(`… ${plural(dropped, "earlier message")} not sent (window ${window})`);
  if (hidden > 0) parts.push(`… ${hidden} more sent, not previewed`);
  for (const message of shown) {
    parts.push(`[${LABELS[message.type]}] ${preview(message.content)}`);
  }
  parts.push(`[user*] ${preview(current.content)}`);
  return `${plural(messages.length, "message")}: ${parts.join(" | ")}`;
}

/**
 * Token line from the provider's real usage metadata; never estimated.
 *   in 812 · out 156 · cached 0 · total 968 · window 12/18 msgs
 * window = earlier messages sent / earlier messages stored for this conversation.
 */
export function describeTokens({ usage, truncated, sent, stored, summary }) {
  const counts = usage
    ? `in ${usage.input} · out ${usage.output} · cached ${usage.cached} · total ${usage.total} · window ${sent}/${stored} msgs`
    : "usage not reported";
  const withSummary = summary === undefined ? counts : `${counts} · summary ${summary ? "yes" : "no"}`;
  return truncated ? `${withSummary} · reply truncated at cap` : withSummary;
}

/** The summariser call's own token line, from its real usage metadata. */
export function describeUsage(usage) {
  return usage ? `in ${usage.input} · out ${usage.output}` : "usage not reported";
}
