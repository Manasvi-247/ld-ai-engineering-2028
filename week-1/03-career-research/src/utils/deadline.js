/** Raised when a request runs past its overall deadline. */
export class DeadlineExceededError extends Error {
  constructor(ms) {
    super(`Request exceeded the ${ms} ms deadline.`);
    this.name = "DeadlineExceededError";
  }
}

/**
 * Runs `task(signal)` and rejects with DeadlineExceededError after `ms`.
 * The signal is aborted at the deadline so in-flight model calls stop too,
 * instead of finishing (and costing tokens) after the client has given up.
 */
export function withDeadline(task, ms) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new DeadlineExceededError(ms);
      controller.abort(error);
      reject(error);
    }, ms);
  });

  return Promise.race([task(controller.signal), deadline]).finally(() => clearTimeout(timer));
}
