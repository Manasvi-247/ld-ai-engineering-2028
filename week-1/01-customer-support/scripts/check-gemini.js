/**
 * Connectivity check: sends one harmless prompt through the shared client so a
 * bad key or model name shows up before the server is involved.
 * Run with: npm run check:gemini
 */
import { generateText } from "../src/llm.js";

try {
  const text = await generateText({
    systemInstruction: "Reply with a single short sentence.",
    contents: "Say hello to confirm the connection works.",
  });
  console.log(text ? `Gemini replied: ${text}` : "Gemini returned no text.");
  if (!text) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error("Gemini connectivity check failed:", error.message);
  process.exitCode = 1;
}
