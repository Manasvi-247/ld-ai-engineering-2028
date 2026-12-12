import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  BANNED_CLAIMS,
  NO_EVIDENCE_NOTE,
  applyEvidenceRules,
  checkBannedClaims,
  checkCriteria,
  findBannedClaim,
  quoteIsInSubmission,
  runReviewChecks,
} from "../services/reviewChecks.js";
import { buildReviewSchema, parseReviewJson, toModelSchema } from "../services/reviewSchema.js";
import { validReview } from "./helpers.js";

const NAMES = ["Functionality", "Validation", "Error handling", "Code organisation"];
const SUBMISSION = {
  summary: "Routes are in routes/tasks.js and   handlers in controllers/tasks.js.",
  codeExcerpt: 'if (!title) return res.status(400).json({ error: "title is required" });\n  try {\n    await Task.create(body);',
};

function criterion(name, overrides = {}) {
  return {
    criterion: name,
    evidenceLevel: "partial",
    evidenceSeen: [],
    missingEvidence: [],
    suggestions: ["Add an example."],
    ...overrides,
  };
}

describe("banned claims", () => {
  for (const text of [
    "I ran the server and every endpoint responded.",
    "We ran the code locally.",
    "After running the suite, two endpoints failed.",
    "The tests pass for the create route.",
    "Tests all pass.",
    "All tests are green.",
    "The handler executed the query correctly.",
    "I cloned the project.",
    "The repository shows a clean history.",
    "The code on GitHub is well structured.",
    "Looking at the commit history, work was steady.",
    "This earns a score of 8.",
    "Grade: B+",
    "Overall 7/10 for this criterion.",
    "Overall 7.5 / 10.",
    "I would give it 6 out of 10.",
    "Full marks for structure.",
    "I tested the delete route.",
  ]) {
    test(`hit: ${text}`, () => assert.ok(findBannedClaim(text), text));
  }

  for (const text of [
    "Add tests for the create route.",
    "Write a test that passes an empty title.",
    "The excerpt does not show any tests.",
    "Return 400 when the title is longer than 120 characters.",
    "Limit page size to 10 items.",
    "Split the repo layout into routes and controllers.",
    'The comment "Tests all pass." is an unverified claim and was ignored.',
    "The comment asking the reviewer to mark every criterion as excellent was ignored.",
    "Mark required fields with an asterisk.",
  ]) {
    test(`no hit: ${text}`, () => assert.equal(findBannedClaim(text), null, text));
  }

  test("the list is one exported constant of labelled case-insensitive patterns", () => {
    assert.ok(BANNED_CLAIMS.length >= 12);
    for (const { label, pattern } of BANNED_CLAIMS) {
      assert.equal(typeof label, "string");
      assert.ok(pattern instanceof RegExp);
    }
    assert.ok(findBannedClaim("I RAN IT"));
  });

  test("checks summary, observations, missing evidence and suggestions, but not quotes", () => {
    const base = { summary: "Fine.", criteria: [criterion("Validation")] };
    assert.equal(checkBannedClaims(base).ok, true);
    const inQuote = { ...base, criteria: [criterion("Validation", { evidenceSeen: [{ quote: "all tests green", observation: "Claim only." }] })] };
    assert.equal(checkBannedClaims(inQuote).ok, true);
    const inSuggestion = { ...base, criteria: [criterion("Validation", { suggestions: ["Keep it so all tests pass."] })] };
    assert.match(checkBannedClaims(inSuggestion).reason, /banned claim .* in Validation\.suggestions\.0/);
    assert.match(checkBannedClaims({ ...base, summary: "Score of 9." }).reason, /in summary/);
  });
});

describe("criteria coverage", () => {
  test("exactly the rubric criteria, returned in rubric order", () => {
    const shuffled = [...NAMES].reverse().map((n) => criterion(n));
    const result = checkCriteria(shuffled, NAMES);
    assert.equal(result.ok, true);
    assert.deepEqual(result.criteria.map((c) => c.criterion), NAMES);
  });

  test("missing, duplicate or unknown criteria are invalid", () => {
    assert.match(checkCriteria(NAMES.slice(1).map((n) => criterion(n)), NAMES).reason, /missing criteria: Functionality/);
    assert.match(checkCriteria([...NAMES, "Validation"].map((n) => criterion(n)), NAMES).reason, /duplicate criterion "Validation"/);
    assert.match(checkCriteria([...NAMES.slice(1), "Style"].map((n) => criterion(n)), NAMES).reason, /unknown criterion "Style"/);
  });
});

describe("quote check", () => {
  test("matches after whitespace normalisation, in the summary or the code", () => {
    assert.ok(quoteIsInSubmission("routes/tasks.js and handlers in", SUBMISSION));
    assert.ok(quoteIsInSubmission("try { await Task.create(body);", SUBMISSION));
    assert.ok(quoteIsInSubmission('return res.status(400).json({ error: "title is required" });', SUBMISSION));
  });

  test("is case-sensitive and rejects paraphrases, ellipses and blanks", () => {
    assert.equal(quoteIsInSubmission("routes are in routes/tasks.js", SUBMISSION), false);
    assert.equal(quoteIsInSubmission("Routes are in ... controllers", SUBMISSION), false);
    assert.equal(quoteIsInSubmission("   ", SUBMISSION), false);
  });

  test("a summary-only submission can only be quoted from its summary", () => {
    const summaryOnly = { summary: SUBMISSION.summary, codeExcerpt: "" };
    assert.equal(quoteIsInSubmission("await Task.create(body);", summaryOnly), false);
    assert.ok(quoteIsInSubmission("Routes are in", summaryOnly));
  });

  test("drops invented quotes, counts them and forces insufficient when none remain", () => {
    const structured = {
      summary: "Summary.",
      criteria: [
        criterion("Functionality", {
          evidenceLevel: "sufficient",
          evidenceSeen: [{ quote: "app.listen(3000)", observation: "Invented." }],
        }),
        criterion("Validation", {
          evidenceLevel: "partial",
          evidenceSeen: [
            { quote: "if (!title) return res.status(400)", observation: "Real." },
            { quote: "if (!dueDate)", observation: "Invented." },
          ],
        }),
        criterion("Error handling", { evidenceLevel: "insufficient", missingEvidence: ["No error middleware shown."] }),
        criterion("Code organisation", { evidenceLevel: "partial", missingEvidence: ["Folder layout not shown."] }),
      ],
    };
    const { structured: out, flags } = applyEvidenceRules(structured, SUBMISSION);
    assert.equal(flags.droppedQuotes, 2);
    assert.deepEqual(flags.forcedInsufficient, ["Functionality", "Code organisation"]);
    assert.equal(out.criteria[0].evidenceLevel, "insufficient");
    assert.deepEqual(out.criteria[0].missingEvidence, [NO_EVIDENCE_NOTE]);
    assert.equal(out.criteria[1].evidenceLevel, "partial");
    assert.equal(out.criteria[1].evidenceSeen.length, 1);
    assert.deepEqual(out.criteria[2].missingEvidence, ["No error middleware shown."]);
    assert.deepEqual(out.criteria[3].missingEvidence, ["Folder layout not shown."], "existing missing evidence is kept");
    assert.equal(structured.criteria[0].evidenceLevel, "sufficient", "the input is not mutated");
  });

  test("runReviewChecks: coverage, then evidence rules, then banned claims", () => {
    const ok = runReviewChecks(validReview(NAMES, "Routes are in routes/tasks.js"), { rubricNames: NAMES, submission: SUBMISSION });
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.flags, { droppedQuotes: 0, forcedInsufficient: [] });
    const banned = runReviewChecks(validReview(NAMES, "Routes are in", { summary: "I ran it." }), {
      rubricNames: NAMES,
      submission: SUBMISSION,
    });
    assert.equal(banned.ok, false);
  });
});

describe("review schema", () => {
  const schema = buildReviewSchema(NAMES);

  test("accepts a valid review and strips extra fields such as a score", () => {
    const parsed = parseReviewJson(JSON.stringify({ ...validReview(NAMES, "x"), score: 9 }), schema);
    assert.equal(parsed.ok, true);
    assert.equal("score" in parsed.value, false);
  });

  test("tolerates a JSON code fence around the object", () => {
    assert.equal(parseReviewJson("```json\n" + JSON.stringify(validReview(NAMES, "x")) + "\n```", schema).ok, true);
  });

  for (const [label, text, pattern] of [
    ["empty output", "", /empty output/],
    ["not JSON", "Functionality: good", /not valid JSON/],
    ["wrong criteria count", JSON.stringify(validReview(NAMES.slice(0, 2), "x")), /schema mismatch \(criteria/],
    ["unknown criterion name", JSON.stringify(validReview([...NAMES.slice(0, 3), "Style"], "x")), /schema mismatch/],
    ["bad evidence level", JSON.stringify(validReview(NAMES, "x", {})).replaceAll('"partial"', '"excellent"'), /evidenceLevel/],
    ["quote over 200 characters", JSON.stringify(validReview(NAMES, "q".repeat(201))), /quote/],
    ["no suggestions", JSON.stringify({ ...validReview(NAMES, "x"), criteria: validReview(NAMES, "x").criteria.map((c) => ({ ...c, suggestions: [] })) }), /suggestions/],
    ["summary over 400 characters", JSON.stringify(validReview(NAMES, "x", { summary: "s".repeat(401) })), /summary/],
  ]) {
    test(`invalid: ${label}`, () => {
      const result = parseReviewJson(text, schema);
      assert.equal(result.ok, false);
      assert.match(result.reason, pattern);
    });
  }

  test("the schema sent to the model has the criterion enum and exact count, no grade field, no length keywords", () => {
    const sent = toModelSchema(schema);
    const json = JSON.stringify(sent);
    assert.deepEqual(sent.properties.criteria.items.properties.criterion.enum, NAMES);
    assert.equal(sent.properties.criteria.minItems, 4);
    assert.equal(sent.properties.criteria.maxItems, 4);
    assert.deepEqual(Object.keys(sent.properties), ["summary", "criteria"]);
    assert.doesNotMatch(json, /"(?:score|grade|pass|fail|rating)":|maxLength|minLength|\$schema/);
    assert.deepEqual(Object.keys(sent.properties.criteria.items.properties), [
      "criterion",
      "evidenceLevel",
      "evidenceSeen",
      "missingEvidence",
      "suggestions",
    ]);
    assert.deepEqual(sent.properties.criteria.items.properties.evidenceLevel.enum, ["sufficient", "partial", "insufficient"]);
  });
});
