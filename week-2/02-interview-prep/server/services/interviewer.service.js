import { INTERVIEWER_SYSTEM_PROMPT, buildInterviewerPrompt } from "../prompts/interviewer.prompt.js";
import { invokeText } from "./model.js";
import { parseQuestions } from "./parsers.js";

// Calls the model with the interviewer prompt and parses the answer. It never touches
// MongoDB: the controller decides whether anything is saved.
export function createInterviewer({ llm }) {
  async function generateQuestions({ profile, questionCount, interviewType }) {
    const text = await invokeText(llm, {
      system: INTERVIEWER_SYSTEM_PROMPT,
      user: buildInterviewerPrompt({ profile, questionCount, interviewType }),
    });
    return { text, parsed: text ? parseQuestions(text, questionCount) : { ok: false, reason: "empty answer" } };
  }

  return { generateQuestions };
}
