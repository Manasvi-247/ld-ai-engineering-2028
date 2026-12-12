// Turns the structured review into the plain-text draft the instructor edits. Deterministic,
// so the same structured review always produces the same text.
const LEVEL_LABEL = {
  sufficient: "sufficient evidence",
  partial: "partial evidence",
  insufficient: "insufficient evidence",
};

function bullets(lines, emptyLine) {
  return (lines.length ? lines : [emptyLine]).map((line) => `- ${line}`).join("\n");
}

function renderCriterion(item) {
  const evidence = item.evidenceSeen.map((e) => `"${e.quote}" — ${e.observation}`);
  return [
    `${item.criterion} (${LEVEL_LABEL[item.evidenceLevel]})`,
    "Evidence seen:",
    bullets(evidence, "None quoted from the submission."),
    "Missing evidence:",
    bullets(item.missingEvidence, "None noted."),
    "Suggestions:",
    bullets(item.suggestions, "None."),
  ].join("\n");
}

export function renderDraftFeedback(structured) {
  return [`Summary\n${structured.summary}`, ...structured.criteria.map(renderCriterion)].join("\n\n");
}
