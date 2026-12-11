import { ChatGoogle } from "@langchain/google";

const apiKey = process.env.GEMINI_API_KEY;
const modelName = process.env.GEMINI_MODEL;

if (!apiKey) throw new Error("Missing GEMINI_API_KEY in .env");
if (!modelName) throw new Error("Missing GEMINI_MODEL in .env");

export { modelName };

// One client for the whole process. A low temperature keeps plans close to the given
// budget; the token ceiling leaves room for a 30-day plan.
export const llm = new ChatGoogle({
  model: modelName,
  apiKey,
  temperature: 0.2,
  maxOutputTokens: 8192,
});
