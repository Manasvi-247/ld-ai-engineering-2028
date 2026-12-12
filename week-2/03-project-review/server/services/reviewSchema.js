import { z } from "zod";
import { EVIDENCE_LEVELS, OUTPUT_LIMITS as L } from "./limits.js";

const text = (max) => z.string().trim().min(1).max(max);

// The fixed review schema. The criterion enum is built from the saved rubric on every
// request, so the model can only name criteria that exist. There is deliberately no score,
// grade or pass/fail field. Descriptions are short because they are sent on every call.
export function buildReviewSchema(criterionNames) {
  const count = criterionNames.length;
  return z.object({
    summary: text(L.summary).describe("1-3 sentences on the evidence; no grade"),
    criteria: z
      .array(
        z.object({
          criterion: z.enum(criterionNames).describe("Exact rubric criterion name"),
          evidenceLevel: z.enum(EVIDENCE_LEVELS),
          evidenceSeen: z
            .array(
              z.object({
                quote: text(L.quote).describe("Exact span copied from the submission"),
                observation: text(L.observation).describe("What the quote shows for this criterion"),
              }),
            )
            .max(L.evidenceItems),
          missingEvidence: z.array(text(L.missingItem)).max(L.missingItems).describe("Evidence the criterion needs but the submission lacks"),
          suggestions: z.array(text(L.suggestion)).min(L.suggestions.min).max(L.suggestions.max).describe("Concrete next steps"),
        }),
      )
      .min(count)
      .max(count)
      .describe("One entry per rubric criterion, in rubric order"),
  });
}

// Gemini's responseJsonSchema accepts a subset of JSON Schema. String length keywords and
// $schema are left out of what is sent; zod still enforces every length after parsing, and
// the descriptions and system prompt state the limits.
const UNSENT_KEYWORDS = new Set(["$schema", "minLength", "maxLength", "pattern"]);

function prune(node) {
  if (Array.isArray(node)) return node.map(prune);
  if (node === null || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !UNSENT_KEYWORDS.has(key))
      .map(([key, value]) => [key, key === "enum" ? value : prune(value)]),
  );
}

export function toModelSchema(schema) {
  return prune(z.toJSONSchema(schema));
}

function describeIssue(issue) {
  const path = issue.path.length ? issue.path.join(".") : "root";
  return `${path}: ${issue.message}`;
}

// Text → JSON → schema. Returns a short reason for the retry log instead of throwing.
export function parseReviewJson(textValue, schema) {
  if (!textValue) return { ok: false, reason: "empty output" };
  let data;
  try {
    data = JSON.parse(textValue.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { ok: false, reason: "output is not valid JSON" };
  }
  const result = schema.safeParse(data);
  if (!result.success) return { ok: false, reason: `schema mismatch (${describeIssue(result.error.issues[0])})` };
  return { ok: true, value: result.data };
}
