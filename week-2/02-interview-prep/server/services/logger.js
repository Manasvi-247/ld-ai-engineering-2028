// Tagged one-line logs for the terminal evidence. Callers pass ids, counts, verdicts and
// timings only; request bodies, answers, connection strings and keys are never logged.
export const consoleLogger = {
  info: (tag, message) => console.log(`[${tag}] ${message}`),
  error: (tag, message) => console.error(`[${tag}] ${message}`),
};

export const silentLogger = { info() {}, error() {} };

export function seconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}
