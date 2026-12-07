import "dotenv/config";

const DEFAULT_PORT = 3003;
const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;
const DEFAULT_CACHE_TTL_MS = 10 * 60_000;

/**
 * Low temperature keeps the analysis close to the retrieved evidence.
 * It reduces variation but does not make answers deterministic.
 */
const MODEL_TEMPERATURE = 0.2;

function requireEnv(env, name) {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. Copy .env.example to .env and set it.`,
    );
  }
  return value;
}

/** Parses an optional positive integer variable, falling back to a default when unset. */
function optionalInteger(env, name, { fallback, min, max }) {
  const raw = env[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

/**
 * Builds the application config from an environment object.
 * Kept pure (no process access) so it can be unit tested.
 * Error messages name the variable but never include its value.
 */
export function loadConfig(env) {
  return Object.freeze({
    geminiApiKey: requireEnv(env, "GEMINI_API_KEY"),
    model: requireEnv(env, "GEMINI_MODEL"),
    tavilyApiKey: requireEnv(env, "TAVILY_API_KEY"),
    port: optionalInteger(env, "PORT", { fallback: DEFAULT_PORT, min: 1, max: 65535 }),
    requestTimeoutMs: optionalInteger(env, "REQUEST_TIMEOUT_MS", {
      fallback: DEFAULT_REQUEST_TIMEOUT_MS,
      min: 1000,
      max: 300_000,
    }),
    cacheTtlMs: optionalInteger(env, "CACHE_TTL_MS", {
      fallback: DEFAULT_CACHE_TTL_MS,
      min: 0,
      max: 86_400_000,
    }),
    temperature: MODEL_TEMPERATURE,
  });
}

function loadConfigOrExit() {
  try {
    return loadConfig(process.env);
  } catch (error) {
    console.error(`Configuration error: ${error.message}`);
    process.exit(1);
  }
}

export const config = loadConfigOrExit();
