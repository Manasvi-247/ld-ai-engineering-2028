import { GoogleGenAI } from "@google/genai";
import { config } from "./config.js";

// One client for the whole process; it is reused by every request.
const ai = new GoogleGenAI({
  apiKey: config.geminiApiKey,
  httpOptions: { timeout: config.requestTimeoutMs },
});

/**
 * Sends one prompt to Gemini and returns the trimmed reply text.
 *
 * Returns an empty string when the model produces no text (for example when a
 * response is blocked), so callers can treat "no answer" uniformly. Network and
 * API errors are left to propagate to the caller.
 *
 * @param {{ systemInstruction: string, contents: string }} prompt
 * @returns {Promise<string>}
 */
export async function generateText({ systemInstruction, contents }) {
  const result = await ai.models.generateContent({
    model: config.geminiModel,
    contents,
    config: {
      systemInstruction,
      temperature: config.temperature,
    },
  });
  return result.text?.trim() ?? "";
}
