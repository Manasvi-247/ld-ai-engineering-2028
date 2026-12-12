import { ChatGoogle } from "@langchain/google";

// One client for the whole process. Temperature 0 keeps two drafts of the same submission
// close to each other, and the output cap keeps every review call cheap.
export function createChatModel({ apiKey, model, maxOutputTokens }) {
  return new ChatGoogle({
    model,
    apiKey,
    temperature: 0,
    maxOutputTokens,
    // The library default (6 retries with backoff) could outlast the per-call timeout.
    maxRetries: 1,
  });
}
