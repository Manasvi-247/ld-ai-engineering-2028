import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { renderDraftFeedback } from "../services/renderFeedback.js";

const STRUCTURED = {
  summary: "The API covers the endpoints and validates the title.",
  criteria: [
    {
      criterion: "Validation",
      evidenceLevel: "partial",
      evidenceSeen: [{ quote: "if (!title) return res.status(400)", observation: "A missing title is rejected." }],
      missingEvidence: ["No check on the id format."],
      suggestions: ["Validate :id before querying.", "Reject unknown status values."],
    },
    {
      criterion: "Error handling",
      evidenceLevel: "insufficient",
      evidenceSeen: [],
      missingEvidence: [],
      suggestions: ["Add error middleware."],
    },
  ],
};

describe("renderDraftFeedback", () => {
  test("renders the exact plain-text layout", () => {
    assert.equal(
      renderDraftFeedback(STRUCTURED),
      `Summary
The API covers the endpoints and validates the title.

Validation (partial evidence)
Evidence seen:
- "if (!title) return res.status(400)" — A missing title is rejected.
Missing evidence:
- No check on the id format.
Suggestions:
- Validate :id before querying.
- Reject unknown status values.

Error handling (insufficient evidence)
Evidence seen:
- None quoted from the submission.
Missing evidence:
- None noted.
Suggestions:
- Add error middleware.`,
    );
  });

  test("is deterministic and keeps criterion order", () => {
    const a = renderDraftFeedback(STRUCTURED);
    assert.equal(renderDraftFeedback(structuredClone(STRUCTURED)), a);
    assert.ok(a.indexOf("Validation (") < a.indexOf("Error handling ("));
  });

  test("has no Markdown and no grade wording", () => {
    const text = renderDraftFeedback(STRUCTURED);
    assert.doesNotMatch(text, /\*\*|^#/m);
    assert.doesNotMatch(text, /score|grade|\/10/i);
  });
});
