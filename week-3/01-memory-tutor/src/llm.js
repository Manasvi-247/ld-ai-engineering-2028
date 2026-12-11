import { ChatGoogle } from "@langchain/google";

/** The Gemini chat model, created once at startup by `index.js` and shared by every request. */
export function createChatModel({ apiKey, model, maxOutputTokens }) {
  return new ChatGoogle({
    model,
    apiKey,
    temperature: 0.4,
    // Caps the reply length (and its cost); a reply cut off here is still returned, flagged in the log.
    maxOutputTokens,
    // The library default (6 retries with backoff) could outlast the per-call timeout.
    maxRetries: 1,
  });
}

/** LangChain returns either a string or an array of content parts. */
export function messageText(result) {
  const content = result?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : (part?.text ?? ""))).join("");
  }
  return "";
}

const isCount = (value) => Number.isInteger(value) && value >= 0;

/**
 * Real token counts from the reply, or null when the provider reported none.
 * @langchain/google fills `usage_metadata` from Gemini's usageMetadata:
 * input_tokens ← promptTokenCount, output_tokens ← candidatesTokenCount + thoughtsTokenCount,
 * total_tokens ← totalTokenCount, input_token_details.cache_read ← cachedContentTokenCount.
 */
export function readUsage(result) {
  const usage = result?.usage_metadata;
  if (!usage || !isCount(usage.input_tokens) || !isCount(usage.output_tokens)) return null;
  const cached = usage.input_token_details?.cache_read;
  return {
    input: usage.input_tokens,
    output: usage.output_tokens,
    cached: isCount(cached) ? cached : 0,
    total: isCount(usage.total_tokens) ? usage.total_tokens : usage.input_tokens + usage.output_tokens,
  };
}

/**
 * True when the reply stopped at maxOutputTokens. @langchain/google copies Gemini's
 * finishReason ("MAX_TOKENS") to response_metadata.finish_reason and maps it to
 * response_metadata.normalized_finish_reason = "length".
 */
export function wasTruncated(result) {
  const meta = result?.response_metadata ?? {};
  return meta.normalized_finish_reason === "length" || String(meta.finish_reason ?? "").toUpperCase() === "MAX_TOKENS";
}

/** The one place the model is called: the assembled messages in; reply text, usage and truncation out. */
export async function invokeModel(model, messages, { timeoutMs }) {
  const result = await model.invoke(messages, { signal: AbortSignal.timeout(timeoutMs) });
  return {
    text: messageText(result).trim(),
    usage: readUsage(result),
    truncated: wasTruncated(result),
  };
}
