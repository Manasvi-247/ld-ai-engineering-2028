// Reads every setting once at startup and fails fast with the names of anything missing.
// Values are returned, never printed: the URI and the key are credentials.
const REQUIRED = ["MONGO_URI", "GEMINI_API_KEY", "GEMINI_MODEL"];

export const DEFAULT_PORT = 8002;
export const DEFAULT_CLIENT_ORIGIN = "http://localhost:5174";

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error(`Missing ${missing.join(", ")} in server/.env`);

  const port = env.PORT === undefined || env.PORT === "" ? DEFAULT_PORT : Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a whole number from 1 to 65535");

  return {
    port,
    mongoUri: env.MONGO_URI.trim(),
    clientOrigin: env.CLIENT_ORIGIN?.trim() || DEFAULT_CLIENT_ORIGIN,
    geminiApiKey: env.GEMINI_API_KEY.trim(),
    geminiModel: env.GEMINI_MODEL.trim(),
  };
}
