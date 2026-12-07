/** A valid request body reused across tests. */
export function validBody(overrides = {}) {
  return {
    topic: "JavaScript",
    difficulty: "beginner",
    question: "What is a closure in JavaScript?",
    candidateAnswer: "A closure is when a function is inside another function.",
    ...overrides,
  };
}
