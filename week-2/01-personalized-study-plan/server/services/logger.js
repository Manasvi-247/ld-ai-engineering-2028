// Tagged one-line logs for the terminal evidence. Callers pass ids, counts and timings
// only; request bodies, connection strings and keys are never logged.
export const consoleLogger = {
  info: (tag, message) => console.log(`[${tag}] ${message}`),
  error: (tag, message) => console.error(`[${tag}] ${message}`),
};

export const silentLogger = { info() {}, error() {} };

export function seconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}
