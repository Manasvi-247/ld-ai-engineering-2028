/**
 * Other words students (and the model) use for each university topic.
 *
 * This is our own lookup data, not part of the starter data. Matching is exact
 * after normalisation (see normaliseTopic), so "End-Term Exams" matches
 * "end-term exams" but an unrelated phrase such as "hostel wifi" matches
 * nothing. Ambiguous words that could mean more than one topic (for example a
 * bare "deadline", used by both fees and assignments) are deliberately left out.
 */
export const TOPIC_ALIASES = Object.freeze({
  attendance: [
    "attendance policy",
    "attendance requirement",
    "attendance percentage",
    "minimum attendance",
  ],
  examination: [
    "exam",
    "exams",
    "examinations",
    "end-term",
    "end-term exam",
    "end-term exams",
    "end-term examination",
    "end-term examinations",
    "final exams",
    "exam dates",
    "exam schedule",
    "test",
    "tests",
  ],
  fees: [
    "fee",
    "fee payment",
    "fee deadline",
    "semester fee",
    "semester fees",
    "payment",
    "payment deadline",
    "tuition",
    "tuition fee",
    "tuition fees",
  ],
  library: [
    "library hours",
    "library timings",
    "library opening hours",
    "library opening time",
    "library closing time",
  ],
  assignments: [
    "assignment",
    "late submission",
    "late submissions",
    "late penalty",
    "submission penalty",
    "deadline penalty",
  ],
  scholarship: [
    "scholarships",
    "merit",
    "merit scholarship",
    "cgpa scholarship",
  ],
});
