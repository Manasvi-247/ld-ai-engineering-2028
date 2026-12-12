import { after, before, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import Rubric from "../models/Rubric.js";
import { healthOf } from "../controllers/health.js";
import {
  buildClient,
  clearDatabase,
  createReactRubric,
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

describe("GET /api/overview", () => {
  test("all zeros and no activity on an empty database", async () => {
    const { http } = buildClient();
    const res = await http.get("/api/overview");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { rubrics: 0, submissions: 0, needsDraft: 0, draftReady: 0, approved: 0, recent: [] });
  });

  test("work-queue counts and the five most recent events", async () => {
    const rubric = await createRubric();
    const react = await createReactRubric();
    const a = await createSubmission(rubric._id);
    const b = await createSubmission(rubric._id, seedSubmission("Notes Service"));
    await createSubmission(rubric._id, seedSubmission("Habit Log API"));
    await createSubmission(react._id, seedSubmission("Sign-up Form"));
    const { http } = buildClient();

    const draftA = (await generateDraft(http, a.id)).body;
    await generateDraft(http, b.id);
    await http.patch(`/api/reviews/${draftA._id}/approve`).send({ finalFeedback: "Released feedback for the task tracker." });
    await generateDraft(http, a.id);

    const res = await http.get("/api/overview");

    assert.equal(res.status, 200);
    const { recent, ...counts } = res.body;
    assert.deepEqual(counts, { rubrics: 2, submissions: 4, needsDraft: 2, draftReady: 1, approved: 1 });
    assert.equal(recent.length, 5);
    assert.deepEqual(recent.slice(0, 4).map((e) => e.type), ["draft_generated", "review_approved", "draft_generated", "draft_generated"]);
    assert.equal(recent[0].projectName, "Task Tracker API");
    assert.equal(recent[0].attempt, 2);
    assert.equal(recent[1].studentLabel, "Student 014");
    assert.equal(recent[2].projectName, "Notes Service");
    assert.equal(recent[4].type, "submission_created");
    const times = recent.map((e) => Date.parse(e.at));
    assert.deepEqual(times, [...times].sort((x, y) => y - x));
  });

  test("500 with a generic message when the database fails", async (t) => {
    t.mock.method(Rubric, "countDocuments", async () => {
      throw Object.assign(new Error("boom"), { name: "MongoServerError" });
    });
    const { http } = buildClient();
    const res = await http.get("/api/overview");
    mock.restoreAll();
    assert.equal(res.status, 500);
    assert.deepEqual(res.body, { error: "A database error occurred. Nothing was changed." });
  });
});

describe("health and routing", () => {
  test("GET /api/health → ok with the database up", async () => {
    const { http } = buildClient();
    const res = await http.get("/api/health");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: "ok", db: "up" });
  });

  test("reports the database as down with 503 for any state but connected", () => {
    for (const state of [0, 2, 3]) {
      assert.deepEqual(healthOf(state), { code: 503, body: { status: "degraded", db: "down" } });
    }
    assert.deepEqual(healthOf(1), { code: 200, body: { status: "ok", db: "up" } });
  });

  test("unknown routes → 404 JSON", async () => {
    const { http } = buildClient();
    const res = await http.get("/api/nothing-here");
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: "Route not found." });
  });
});
