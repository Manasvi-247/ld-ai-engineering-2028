import { randomBytes } from "node:crypto";

const TAG_WIDTH = "[agent]".length;

/** Short id that ties together every log line of one request. */
export function createRequestId() {
  return randomBytes(2).toString("hex");
}

/** Formats a duration in milliseconds as seconds, e.g. 1430 → "1.4s". */
export function formatSeconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Formats a short duration in whole milliseconds, e.g. 0.4 → "<1ms", 2.6 → "3ms". */
export function formatMs(ms) {
  return ms < 1 ? "<1ms" : `${Math.round(ms)}ms`;
}

/** Collapses whitespace and caps length so user text stays on one short line. */
export function oneLine(value, maxLength = 120) {
  const text = String(value).replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/** "1 tool call", "2 tool calls"; "1 search", "2 searches" with an explicit plural. */
export function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** `{productName:"MacBook Air"}`: tool arguments on one short log line. */
export function formatArgs(args) {
  const parts = Object.entries(args ?? {}).map(([key, value]) => `${key}:${JSON.stringify(value)}`);
  return oneLine(`{${parts.join(",")}}`, 200);
}

/**
 * Terminal trace logger. Each line is `[tag] <request id> <message>`, with tags
 * padded so ids line up. Writers are injectable so tests can capture or
 * silence output. Callers must never pass keys.
 */
export function createLogger({ info = console.log, error = console.error } = {}) {
  const line = (output, tag) => (id, message) =>
    output(`${`[${tag}]`.padEnd(TAG_WIDTH)} ${id} ${message}`);

  return Object.freeze({
    agent: line(info, "agent"),
    tool: line(info, "tool"),
    guard: line(info, "guard"),
    error: line(error, "error"),
  });
}
