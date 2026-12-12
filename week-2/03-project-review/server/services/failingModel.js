// Stands in for Gemini when the server is started with --simulate-provider-failure, so the
// "provider error → nothing saved" case can be shown live. The short delay lets the UI's
// loading state appear before the 502, as it would with a real timeout or outage.
export function createFailingModel({ delayMs = 800 } = {}) {
  return {
    async invoke() {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      throw new Error("Simulated provider failure");
    },
  };
}
