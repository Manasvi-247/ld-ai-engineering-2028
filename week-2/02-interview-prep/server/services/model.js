const MODEL_TIMEOUT_MS = 60_000;

// LangChain returns either a string or an array of content parts.
export function messageText(result) {
  if (typeof result?.text === "string") return result.text;
  const content = result?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : part?.text ?? "")).join("");
  }
  return "";
}

// The one place the model is called: system + user message, a timeout, and only the final
// text back. Provider metadata never leaves this function.
export async function invokeText(llm, { system, user }) {
  const result = await llm.invoke(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { signal: AbortSignal.timeout(MODEL_TIMEOUT_MS) },
  );
  return messageText(result).trim();
}
