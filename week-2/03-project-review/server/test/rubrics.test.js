import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import Rubric from "../models/Rubric.js";
import { MISSING_ID, buildClient, clearDatabase, createRubric, createSubmission, rubricBody, startDatabase } from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

describe("POST /api/rubrics", () => {
  test("201 with the saved rubric, fields trimmed", async () => {
    const { http, logger } = buildClient();
    const res = await http.post("/api/rubrics").send(rubricBody({ title: "  Express REST API  " }));
    assert.equal(res.status, 201);
    assert.equal(res.body.title, "Express REST API");
    assert.equal(res.body.criteria.length, 4);
    assert.ok(res.body._id && res.body.createdAt);
    assert.equal(await Rubric.countDocuments(), 1);
    assert.ok(logger.lines.some((l) => l.startsWith("[rubric] create → 201")));
  });

  const criteria = (n) => Array.from({ length: n }, (_, i) => ({ name: `Criterion ${i + 1}`, description: "A description long enough." }));
  for (const [label, body, pattern] of [
    ["not an object", ["x"], /Send a JSON body/],
    ["title too short", rubricBody({ title: "AB" }), /title must be at least 3/],
    ["title too long", rubricBody({ title: "t".repeat(121) }), /title must be at most 120/],
    ["blank title", rubricBody({ title: "   " }), /title must not be blank/],
    ["instructions too short", rubricBody({ assignmentInstructions: "Too short." }), /assignmentInstructions must be at least 20/],
    ["instructions too long", rubricBody({ assignmentInstructions: "i".repeat(4001) }), /at most 4,000/],
    ["criteria missing", rubricBody({ criteria: undefined }), /criteria must be an array/],
    ["no criteria", rubricBody({ criteria: [] }), /at least 1 criterion/],
    ["nine criteria", rubricBody({ criteria: criteria(9) }), /at most 8 criteria/],
    ["criterion not an object", rubricBody({ criteria: ["Functionality"] }), /criteria\[0\] must be an object/],
    ["criterion name too short", rubricBody({ criteria: [{ name: "F", description: "A description long enough." }] }), /criteria\[0\]\.name must be at least 2/],
    ["criterion description too short", rubricBody({ criteria: [{ name: "Function", description: "Short" }] }), /criteria\[0\]\.description must be at least 10/],
    [
      "duplicate criterion names (case-insensitive)",
      rubricBody({ criteria: [...criteria(2), { name: " criterion 1 ", description: "Another description." }] }),
      /unique: "criterion 1" appears more than once/,
    ],
  ]) {
    test(`400: ${label}`, async () => {
      const { http } = buildClient();
      const res = await http.post("/api/rubrics").send(body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, pattern);
      assert.equal(await Rubric.countDocuments(), 0);
    });
  }

  test("400 for malformed JSON", async () => {
    const { http } = buildClient();
    const res = await http.post("/api/rubrics").set("content-type", "application/json").send("{bad");
    assert.equal(res.status, 400);
    assert.equal(res.body.error, "The request body must be valid JSON.");
  });
});

describe("GET /api/rubrics", () => {
  test("lists newest first with a submission count", async () => {
    const older = await createRubric({ title: "Older rubric" });
    const newer = await createRubric({ title: "Newer rubric" });
    await createSubmission(older._id);
    await createSubmission(older._id);
    const { http } = buildClient();
    const res = await http.get("/api/rubrics");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((r) => r.title), ["Newer rubric", "Older rubric"]);
    assert.deepEqual(res.body.map((r) => r.submissionCount), [0, 2]);
    assert.equal(res.body[0]._id, newer.id);
  });

  test("GET /:id 200, 404 missing, 400 malformed", async () => {
    const rubric = await createRubric();
    const { http } = buildClient();
    const ok = await http.get(`/api/rubrics/${rubric.id}`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.criteria[0].name, "Functionality");
    assert.equal(ok.body.submissionCount, 0);
    const missing = await http.get(`/api/rubrics/${MISSING_ID}`);
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error, "Rubric not found.");
    const bad = await http.get("/api/rubrics/not-an-id");
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /valid MongoDB ObjectId/);
  });
});
