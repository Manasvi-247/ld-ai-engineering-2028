import { ChatGoogle } from "@langchain/google";

// One client for the whole process, shared by the interviewer and the evaluator. A low
// temperature keeps grading consistent between runs of the same answer.
export function createChatModel({ apiKey, model }) {
  return new ChatGoogle({
    model,
    apiKey,
    temperature: 0.3,
    maxOutputTokens: 2048,
  });
}
