// Tagged one-line logs for the terminal evidence. Callers pass ids, counts, flags and
// timings only; submission text, prompts, connection strings and keys are never logged.
export const consoleLogger = {
  info: (tag, message) => console.log(`[${tag}] ${message}`),
  error: (tag, message) => console.error(`[${tag}] ${message}`),
};

export const silentLogger = { info() {}, error() {} };

export function seconds(ms) {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function criteriaCount(n) {
  return `${n} ${n === 1 ? "criterion" : "criteria"}`;
}
