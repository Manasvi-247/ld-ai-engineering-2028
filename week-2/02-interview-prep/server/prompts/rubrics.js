// Interview types, rubrics and level guidance are data, not prose buried in a prompt, so the
// README, the prompts and the tests all read the same definitions.

export const EXPERIENCE_LEVELS = ["Beginner", "Intermediate", "Advanced"];
export const INTERVIEW_TYPES = ["conceptual", "coding"];
export const RUBRIC_KEYS = ["conceptual", "coding"];
export const VERDICTS = ["Correct", "Partially correct", "Incorrect"];

export const LEVEL_GUIDANCE = {
  Beginner:
    "Fundamentals only: definitions, how a feature behaves, and small everyday examples. One idea per question, no trick questions.",
  Intermediate:
    "Applied knowledge: how features interact, common pitfalls, debugging a realistic bug, and choosing between two approaches with a reason.",
  Advanced:
    "Depth and judgement: internals, performance, failure modes, trade-offs at scale and design decisions a senior engineer would defend.",
};

export const INTERVIEW_TYPE_STYLES = {
  conceptual: {
    label: "Conceptual",
    style:
      "Ask the candidate to explain, compare or justify ideas in words (\"Explain…\", \"What is the difference between…\", \"When would you use…\"). Do not ask them to write code.",
  },
  coding: {
    label: "Coding",
    style:
      "Ask the candidate to write or fix code (\"Write a function that…\", \"Implement…\", \"Find the bug in…\"). State the input and the expected output in the question, and ask for the time and space complexity or the edge cases to handle.",
  },
};

export const RUBRICS = {
  conceptual: {
    label: "Conceptual interview",
    criteria: [
      { name: "Accuracy", description: "Statements are technically correct; no misconceptions." },
      { name: "Depth", description: "Explains why and how, not only what, at the depth expected for the level." },
      { name: "Use of examples", description: "Supports the explanation with a concrete, correct example." },
      { name: "Clarity of explanation", description: "Ideas are ordered and easy to follow; terms are used precisely." },
    ],
  },
  coding: {
    label: "Coding interview",
    criteria: [
      { name: "Correctness", description: "The solution produces the right output for the stated inputs." },
      { name: "Edge cases", description: "Handles empty, single-item, duplicate, invalid and boundary inputs." },
      { name: "Time/space complexity", description: "States the complexity correctly and avoids needless work." },
      { name: "Code quality and naming", description: "Readable structure, meaningful names, no dead code." },
    ],
  },
};
