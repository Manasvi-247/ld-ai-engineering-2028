import {
  STUDY_PLANNER_SYSTEM_PROMPT,
  buildStudyPlannerPrompt,
} from "../prompts/GoalPrompt.js";

const PLANNER_TIMEOUT_MS = 60_000;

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

// The planner only writes text. Validation, the time budget and persistence stay in the
// controller, so the same planner serves preview and regenerate without touching MongoDB.
export function createPlanner({ llm, modelName }) {
  async function generateStudyPlan({ goal, window }) {
    const messages = [
      { role: "system", content: STUDY_PLANNER_SYSTEM_PROMPT },
      { role: "user", content: buildStudyPlannerPrompt({ goal, window }) },
    ];
    const result = await llm.invoke(messages, { signal: AbortSignal.timeout(PLANNER_TIMEOUT_MS) });
    return messageText(result).trim();
  }

  return { modelName, generateStudyPlan };
}
