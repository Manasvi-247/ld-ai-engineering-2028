const MODEL_TIMEOUT_MS = 60_000;

// LangChain returns either a string or an array of content parts. Thinking parts arrive as
// { type: "reasoning" } blocks without a text field, so they are skipped here.
export function messageText(result) {
  const content = result?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : (part?.text ?? ""))).join("");
  }
  return "";
}

const isCount = (value) => Number.isInteger(value) && value >= 0;

// Real token counts from the reply, or null when the provider reported none.
// @langchain/google fills usage_metadata from Gemini's usageMetadata: input_tokens ←
// promptTokenCount, output_tokens ← candidatesTokenCount + thoughtsTokenCount,
// total_tokens ← totalTokenCount, input_token_details.cache_read ← cachedContentTokenCount.
export function readUsage(result) {
  const usage = result?.usage_metadata;
  if (!usage || !isCount(usage.input_tokens) || !isCount(usage.output_tokens)) return null;
  const cached = usage.input_token_details?.cache_read;
  return {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cachedTokens: isCount(cached) ? cached : 0,
    totalTokens: isCount(usage.total_tokens) ? usage.total_tokens : usage.input_tokens + usage.output_tokens,
  };
}

// Adds the usage of a retried call to the first one, so the saved review shows what the
// draft really cost.
export function addUsage(a, b) {
  if (!a) return b;
  if (!b) return a;
  return Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + b[key]]));
}

// True when the reply stopped at maxOutputTokens; the JSON is then cut off and unusable.
export function wasTruncated(result) {
  const meta = result?.response_metadata ?? {};
  return meta.normalized_finish_reason === "length" || String(meta.finish_reason ?? "").toUpperCase() === "MAX_TOKENS";
}

// The one place the model is called. responseSchema is a @langchain/google call option: it
// becomes Gemini's generationConfig.responseJsonSchema with responseMimeType
// "application/json", so the reply is constrained to the review schema. This is the same
// request withStructuredOutput({ method: "jsonSchema" }) sends; calling it directly keeps
// usage_metadata and lets the caller report exactly why an answer was rejected.
export async function invokeStructured(llm, { system, user, responseSchema }) {
  const result = await llm.invoke(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { responseSchema, signal: AbortSignal.timeout(MODEL_TIMEOUT_MS) },
  );
  return { text: messageText(result).trim(), usage: readUsage(result), truncated: wasTruncated(result) };
}
