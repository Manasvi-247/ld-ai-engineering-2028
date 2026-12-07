import "dotenv/config";

const DEFAULT_PORT = 3002;

/**
 * Low temperature keeps grading more consistent between runs.
 * It reduces variation but does not make the evaluation deterministic.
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

function parsePort(rawPort) {
  if (rawPort === undefined || rawPort.trim() === "") {
    return DEFAULT_PORT;
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  return port;
}

/**
 * Builds the application config from an environment object.
 * Kept pure (no process access) so it can be unit tested.
 * Error messages name the variable but never include its value.
 */
export function loadConfig(env) {
  return Object.freeze({
    apiKey: requireEnv(env, "GEMINI_API_KEY"),
    model: requireEnv(env, "GEMINI_MODEL"),
    port: parsePort(env.PORT),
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
