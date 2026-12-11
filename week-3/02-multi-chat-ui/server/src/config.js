import { MEMORY_MODES } from "./memory/index.js";

export const DEFAULT_PORT = 8302;
export const DEFAULT_MEMORY_MODE = "map";
export const DEFAULT_MODEL_TIMEOUT_MS = 30_000;
// 12 messages = the latest 6 user/assistant turns; 0 sends the whole history.
export const DEFAULT_HISTORY_WINDOW_MESSAGES = 12;
export const DEFAULT_MAX_OUTPUT_TOKENS = 800;
// Rolling summary of turns that leave the window: on by default, in batches of
// 2 turns, with a short output cap for the summariser call.
export const DEFAULT_SUMMARY_ENABLED = true;
export const DEFAULT_SUMMARY_MIN_BATCH = 4;
export const DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS = 200;

function optionalBoolean(env, name, fallback) {
  const raw = env[name]?.trim().toLowerCase();
  if (!raw) return fallback;
  if (["true", "1", "yes", "on"].includes(raw)) return true;
  if (["false", "0", "no", "off"].includes(raw)) return false;
  throw new Error(`${name} must be true or false.`);
}

function summaryMinBatch(env) {
  const value = optionalInteger(env, "SUMMARY_MIN_BATCH", { fallback: DEFAULT_SUMMARY_MIN_BATCH, min: 2, max: 100 });
  if (value % 2 !== 0) {
    throw new Error("SUMMARY_MIN_BATCH must be an even number (whole user/assistant pairs).");
  }
  return value;
}

function requireEnv(env, name) {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable ${name}. Copy .env.example to .env and set it.`);
  }
  return value;
}

function optionalInteger(env, name, { fallback, min, max }) {
  const raw = env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

// The window must hold whole user/assistant pairs, so it has to be even.
function historyWindow(env) {
  const value = optionalInteger(env, "HISTORY_WINDOW_MESSAGES", {
    fallback: DEFAULT_HISTORY_WINDOW_MESSAGES,
    min: 0,
    max: 1000,
  });
  if (value % 2 !== 0) {
    throw new Error("HISTORY_WINDOW_MESSAGES must be an even number (whole user/assistant pairs), or 0 for no limit.");
  }
  return value;
}

function memoryMode(env) {
  const raw = env.MEMORY_MODE?.trim().toLowerCase();
  if (!raw) return DEFAULT_MEMORY_MODE;
  if (!MEMORY_MODES.includes(raw)) {
    throw new Error(`MEMORY_MODE must be one of ${MEMORY_MODES.join(", ")}.`);
  }
  return raw;
}

/**
 * Builds the config from an environment object. Pure, so it can be unit tested.
 * Error messages name the variable but never include its value: the key is a credential.
 */
export function loadConfig(env) {
  return Object.freeze({
    geminiApiKey: requireEnv(env, "GEMINI_API_KEY"),
    geminiModel: requireEnv(env, "GEMINI_MODEL"),
    port: optionalInteger(env, "PORT", { fallback: DEFAULT_PORT, min: 1, max: 65535 }),
    memoryMode: memoryMode(env),
    modelTimeoutMs: optionalInteger(env, "MODEL_TIMEOUT_MS", {
      fallback: DEFAULT_MODEL_TIMEOUT_MS,
      min: 1000,
      max: 300_000,
    }),
    historyWindowMessages: historyWindow(env),
    maxOutputTokens: optionalInteger(env, "MAX_OUTPUT_TOKENS", {
      fallback: DEFAULT_MAX_OUTPUT_TOKENS,
      min: 16,
      max: 65_536,
    }),
    summaryEnabled: optionalBoolean(env, "SUMMARY_ENABLED", DEFAULT_SUMMARY_ENABLED),
    summaryMinBatch: summaryMinBatch(env),
    summaryMaxOutputTokens: optionalInteger(env, "SUMMARY_MAX_OUTPUT_TOKENS", {
      fallback: DEFAULT_SUMMARY_MAX_OUTPUT_TOKENS,
      min: 32,
      max: 4096,
    }),
  });
}
