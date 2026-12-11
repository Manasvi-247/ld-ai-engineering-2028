import { buildEvaluatorPrompt, buildEvaluatorSystemPrompt } from "../prompts/evaluator.prompt.js";
import { invokeText } from "./model.js";
import { parseFeedback } from "./parsers.js";

// A separate system prompt from the interviewer: the evaluator only grades, against the
// rubric chosen for this request. Like the interviewer, it never writes to MongoDB.
export function createEvaluator({ llm }) {
  async function evaluateAnswer({ profile, question, answer, rubric }) {
    const text = await invokeText(llm, {
      system: buildEvaluatorSystemPrompt(rubric),
      user: buildEvaluatorPrompt({ profile, question, answer }),
    });
    return { text, parsed: text ? parseFeedback(text) : { ok: false, reason: "empty answer" } };
  }

  return { evaluateAnswer };
}
