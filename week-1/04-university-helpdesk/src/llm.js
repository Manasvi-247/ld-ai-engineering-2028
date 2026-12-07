import { ChatGoogle } from "@langchain/google";
import { config } from "./config.js";
import { LIMITS } from "./limits.js";

/** Single reusable Gemini chat model, created once when the module loads. */
export const llm = new ChatGoogle({
  model: config.model,
  apiKey: config.geminiApiKey,
  temperature: config.temperature,
  // The default (6 retries with backoff) could outlast the request deadline.
  maxRetries: LIMITS.MODEL_MAX_RETRIES,
});
