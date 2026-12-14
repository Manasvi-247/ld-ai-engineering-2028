// Tagged one-line logs for the terminal evidence. Callers pass ids, counts,
// timings and short previews only: never whole conversations, and never keys.
export const consoleLogger = Object.freeze({
  info: (tag, message) => console.log(`[${tag}] ${message}`),
  error: (tag, message) => console.error(`[${tag}] ${message}`),
});

export const silentLogger = Object.freeze({ info() {}, error() {} });

/** 1834 → "1.8s". */
export function seconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** "1 message", "4 messages". */
export function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** Collapses whitespace and caps the length, so user text stays a short preview on one line. */
export function oneLine(value, maxLength) {
  const text = String(value).replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/** An error's class name only: messages from the driver or the provider can contain hosts or request details. */
export function errorName(error) {
  return error?.name ?? "Error";
}
