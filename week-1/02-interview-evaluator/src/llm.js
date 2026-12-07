import { ChatGoogle } from "@langchain/google";
import { config } from "./config.js";

/** Single reusable Gemini chat model, created once when the module loads. */
export const llm = new ChatGoogle({
  model: config.model,
  apiKey: config.apiKey,
  temperature: config.temperature,
});
