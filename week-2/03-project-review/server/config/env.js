// Reads every setting once at startup and fails fast with the names of anything missing.
// Values are returned, never printed: the URI and the key are credentials.
const REQUIRED = ["MONGO_URI", "GEMINI_API_KEY", "GEMINI_MODEL"];

export const DEFAULT_PORT = 8003;
export const DEFAULT_CLIENT_ORIGIN = "http://localhost:5175";
export const DEFAULT_REVIEW_MAX_OUTPUT_TOKENS = 1500;
const OUTPUT_TOKENS = { min: 200, max: 8192 };

function wholeNumber(raw, fallback, { min, max }, name) {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}`);
  }
  return value;
}

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error(`Missing ${missing.join(", ")} in server/.env`);

  return {
    port: wholeNumber(env.PORT, DEFAULT_PORT, { min: 1, max: 65535 }, "PORT"),
    mongoUri: env.MONGO_URI.trim(),
    clientOrigin: env.CLIENT_ORIGIN?.trim() || DEFAULT_CLIENT_ORIGIN,
    geminiApiKey: env.GEMINI_API_KEY.trim(),
    geminiModel: env.GEMINI_MODEL.trim(),
    reviewMaxOutputTokens: wholeNumber(
      env.REVIEW_MAX_OUTPUT_TOKENS,
      DEFAULT_REVIEW_MAX_OUTPUT_TOKENS,
      OUTPUT_TOKENS,
      "REVIEW_MAX_OUTPUT_TOKENS",
    ),
  };
}
