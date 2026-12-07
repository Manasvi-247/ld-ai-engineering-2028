import "dotenv/config";

const DEFAULT_PORT = 3001;

/**
 * Stops the process with a readable message instead of a stack trace, so a
 * missing `.env` value is obvious at startup rather than on the first request.
 */
function failStartup(message) {
  console.error(`[config] ${message}`);
  process.exit(1);
}

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    failStartup(`${name} is not set. Copy .env.example to .env and provide a value.`);
  }
  return value;
}

function readPort() {
  const raw = process.env.PORT?.trim();
  if (!raw) {
    return DEFAULT_PORT;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    failStartup(`PORT must be an integer between 1 and 65535 (received "${raw}").`);
  }
  return port;
}

// The key is only checked for presence; its value is never logged.
export const config = Object.freeze({
  geminiApiKey: requireEnv("GEMINI_API_KEY"),
  geminiModel: requireEnv("GEMINI_MODEL"),
  port: readPort(),
  // Support replies must restate policy, not get creative with it.
  temperature: 0.2,
  requestTimeoutMs: 30000,
});
