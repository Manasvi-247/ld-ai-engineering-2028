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

/** Collapses whitespace and caps length so user or web text stays on one short line. */
export function oneLine(value, maxLength = 120) {
  const text = String(value).replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/**
 * Terminal trace logger. Each line is `[tag] <request id> <message>`, with tags
 * padded so ids line up. Writers are injectable so tests can capture or
 * silence output. Callers must never pass keys or full page contents.
 */
export function createLogger({ info = console.log, error = console.error } = {}) {
  const line = (write, tag) => (id, message) =>
    write(`${`[${tag}]`.padEnd(TAG_WIDTH)} ${id} ${message}`);

  return Object.freeze({
    agent: line(info, "agent"),
    tool: line(info, "tool"),
    guard: line(info, "guard"),
    cache: line(info, "cache"),
    error: line(error, "error"),
  });
}

/** Logger that discards everything. */
export const silentLogger = createLogger({ info: () => {}, error: () => {} });
