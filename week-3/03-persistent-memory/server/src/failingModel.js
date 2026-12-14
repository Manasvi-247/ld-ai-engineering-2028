// Stands in for Gemini when the server starts with --simulate-provider-failure,
// so "a failed call leaves history unchanged" can be shown live. The short
// delay makes it look like a real outage or timeout.
export function createFailingModel({ delayMs = 800 } = {}) {
  return Object.freeze({
    async invoke() {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      throw new Error("Simulated provider failure");
    },
  });
}
