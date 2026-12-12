// One table of limits shared by request validation, the Mongoose schemas and the model
// output schema, so a value accepted at one layer is never rejected by the next.
export const LIMITS = {
  rubricTitle: { min: 3, max: 120 },
  instructions: { min: 20, max: 4000 },
  criterionName: { min: 2, max: 60 },
  criterionDescription: { min: 10, max: 600 },
  criteria: { min: 1, max: 8 },
  projectName: { min: 2, max: 120 },
  studentLabel: { max: 40 },
  summary: { min: 20, max: 2000 },
  codeExcerpt: { max: 6000 },
  finalFeedback: { min: 20, max: 6000 },
};

// Limits on the model's answer (see services/reviewSchema.js).
export const OUTPUT_LIMITS = {
  summary: 400,
  quote: 200,
  observation: 240,
  evidenceItems: 4,
  missingItem: 200,
  missingItems: 4,
  suggestion: 200,
  suggestions: { min: 1, max: 3 },
};

export const MAX_DRAFTS_PER_SUBMISSION = 3;
export const EVIDENCE_LEVELS = ["sufficient", "partial", "insufficient"];
export const SUBMISSION_STATUSES = ["pending", "reviewed"];
export const REVIEW_STATUSES = ["draft", "approved"];
