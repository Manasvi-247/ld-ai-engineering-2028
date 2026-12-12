import { after, before, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import Submission from "../models/Submission.js";
import {
  MISSING_ID,
  buildClient,
  clearDatabase,
  createRubric,
  createSubmission,
  generateDraft,
  seedSubmission,
  startDatabase,
} from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

function body(rubricId, overrides = {}) {
  return { rubricId, ...seedSubmission("Task Tracker API"), ...overrides };
}

describe("POST /api/submissions", () => {
  test("201 pending, with the rubric populated and no reviews", async () => {
    const rubric = await createRubric();
    const { http, llm } = buildClient();
    const res = await http.post("/api/submissions").send(body(rubric.id));
    assert.equal(res.status, 201);
    assert.equal(res.body.status, "pending");
    assert.equal(res.body.rubric._id, rubric.id);
    assert.equal(res.body.rubric.title, rubric.title);
    assert.equal(res.body.studentLabel, "Student 014");
    assert.equal(res.body.reviewStatus, "none");
    assert.equal(res.body.reviewCount, 0);
    assert.equal(llm.calls.length, 0, "creating a submission never calls the model");
  });

  test("code excerpt and student label are optional (summary-only submission)", async () => {
    const rubric = await createRubric();
    const { http } = buildClient();
    const { studentLabel, codeExcerpt, ...rest } = body(rubric.id);
    const res = await http.post("/api/submissions").send(rest);
    assert.equal(res.status, 201);
    assert.equal(res.body.codeExcerpt, "");
    assert.equal(res.body.studentLabel, "");
  });

  test("code indentation is kept", async () => {
    const rubric = await createRubric();
    const { http } = buildClient();
    const code = "function a() {\n    return 1;\n}";
    const res = await http.post("/api/submissions").send(body(rubric.id, { codeExcerpt: `\n${code}   \n\n` }));
    assert.equal(res.body.codeExcerpt, code);
  });

  test("404 when the rubric does not exist", async () => {
    const { http } = buildClient();
    const res = await http.post("/api/submissions").send(body(MISSING_ID));
    assert.equal(res.status, 404);
    assert.equal(res.body.error, "Rubric not found.");
    assert.equal(await Submission.countDocuments(), 0);
  });

  for (const [label, patch, pattern] of [
    ["malformed rubricId", { rubricId: "abc" }, /rubricId must be a valid MongoDB ObjectId/],
    ["missing rubricId", { rubricId: undefined }, /rubricId must be a valid/],
    ["project name too short", { projectName: "A" }, /projectName must be at least 2/],
    ["project name too long", { projectName: "p".repeat(121) }, /projectName must be at most 120/],
    ["student label too long", { studentLabel: "s".repeat(41) }, /studentLabel must be at most 40/],
    ["summary missing", { summary: undefined }, /summary must be a string/],
    ["summary blank", { summary: "    " }, /summary must not be blank/],
    ["summary too short", { summary: "Too short." }, /summary must be at least 20/],
    ["summary too long", { summary: "s".repeat(2001) }, /summary must be at most 2,000/],
    ["code too long", { codeExcerpt: "c".repeat(6001) }, /codeExcerpt must be at most 6,000/],
    ["code not a string", { codeExcerpt: 42 }, /codeExcerpt must be a string/],
  ]) {
    test(`400: ${label}`, async () => {
      const rubric = await createRubric();
      const { http } = buildClient();
      const res = await http.post("/api/submissions").send(body(rubric.id, patch));
      assert.equal(res.status, 400);
      assert.match(res.body.error, pattern);
      assert.equal(await Submission.countDocuments(), 0);
    });
  }
});

describe("GET /api/submissions", () => {
  test("newest first with rubric title, status, review status and counts", async () => {
    const rubric = await createRubric();
    const first = await createSubmission(rubric._id, { projectName: "First project" });
    await createSubmission(rubric._id, { projectName: "Second project", codeExcerpt: "" });
    const { http } = buildClient();
    await generateDraft(http, first.id);

    const res = await http.get("/api/submissions");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((s) => s.projectName), ["Second project", "First project"]);
    const [second, firstRow] = res.body;
    assert.deepEqual(second.rubric, { _id: rubric.id, title: rubric.title });
    assert.equal(second.reviewStatus, "none");
    assert.equal(second.codeLength, 0);
    assert.equal(firstRow.reviewStatus, "draft");
    assert.equal(firstRow.reviewCount, 1);
    assert.equal(firstRow.draftCount, 1);
    assert.equal(firstRow.status, "pending");
    assert.ok(firstRow.codeLength > 0);
    assert.equal("codeExcerpt" in firstRow, false, "the list leaves out the code");
  });

  test("filters by status; 400 for an unknown status", async () => {
    const rubric = await createRubric();
    await createSubmission(rubric._id);
    await createSubmission(rubric._id, { status: "reviewed" });
    const { http } = buildClient();
    assert.equal((await http.get("/api/submissions?status=pending")).body.length, 1);
    assert.equal((await http.get("/api/submissions?status=reviewed")).body.length, 1);
    const bad = await http.get("/api/submissions?status=done");
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /status must be one of pending, reviewed/);
  });

  test("GET /:id 200 with the full rubric; 404 missing; 400 malformed", async () => {
    const rubric = await createRubric();
    const submission = await createSubmission(rubric._id);
    const { http } = buildClient();
    const ok = await http.get(`/api/submissions/${submission.id}`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.rubric.criteria.length, 4);
    assert.equal(ok.body.codeExcerpt, submission.codeExcerpt);
    assert.equal(ok.body.reviewStatus, "none");
    assert.equal((await http.get(`/api/submissions/${MISSING_ID}`)).status, 404);
    assert.equal((await http.get("/api/submissions/xyz")).status, 400);
  });

  test("500 with a generic message when the database fails", async (t) => {
    t.mock.method(Submission, "find", () => {
      throw Object.assign(new Error("connection refused at mongodb://secret"), { name: "MongoNetworkError" });
    });
    const { http, logger } = buildClient();
    const res = await http.get("/api/submissions");
    mock.restoreAll();
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: "A database error occurred. Nothing was changed." });
    assert.ok(logger.lines.includes("[db] GET /api/submissions → 500 MongoNetworkError"));
    assert.ok(!JSON.stringify(res.body).includes("secret"));
  });
});
