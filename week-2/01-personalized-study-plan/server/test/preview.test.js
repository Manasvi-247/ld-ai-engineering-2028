import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import StudyPlan from "../models/StudyPlan.js";
import {
  NOW,
  SAMPLE_PLAN,
  buildClient,
  clearDatabase,
  createGoal,
  fakePlanner,
  isoDay,
  startDatabase,
} from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

describe("POST /api/plans/preview", () => {
  test("the brief's React goal: 200 with 5 days, 7.5 h, goalVersion and plan", async () => {
    const goal = await createGoal();
    const { http, planner } = buildClient();

    const res = await http.post("/api/plans/preview").send({ goalId: goal.id });

    assert.equal(res.status, 200);
    assert.equal(res.body.goalId, goal.id);
    assert.equal(res.body.days, 5);
    assert.equal(res.body.availableHours, 7.5);
    assert.equal(res.body.goalVersion, goal.updatedAt.toISOString());
    assert.equal(res.body.generatedPlan, SAMPLE_PLAN);
    assert.match(res.body.previewId, /^[0-9a-f-]{36}$/);
    assert.equal(res.body.hoursPerDay, 1.5);
    assert.equal(res.body.proficiency, "Beginner");
    assert.equal(res.body.startDate, "2026-12-11");
    assert.equal(res.body.endDate, "2026-12-15");
    assert.equal(planner.calls.length, 1);
  });

  test("the planner gets the goal from MongoDB and the window calculated in code", async () => {
    const goal = await createGoal();
    const { http, planner } = buildClient();

    await http.post("/api/plans/preview").send({ goalId: goal.id, hoursPerDay: 24, deadline: "2030-01-01", days: 99 });

    const [{ goal: sent, window }] = planner.calls;
    assert.equal(sent.id, goal.id);
    assert.deepEqual([...sent.topics], ["Hooks", "Routing", "Redux"]);
    assert.equal(sent.hoursPerDay, 1.5);
    assert.equal(window.days, 5);
    assert.equal(window.availableHours, 7.5);
  });

  test("deadline today: a one-day plan", async () => {
    const goal = await createGoal({ deadline: isoDay(0), hoursPerDay: 2 });
    const { http } = buildClient();

    const res = await http.post("/api/plans/preview").send({ goalId: goal.id });

    assert.equal(res.status, 200);
    assert.equal(res.body.days, 1);
    assert.equal(res.body.availableHours, 2);
  });

  test("past deadline: 400 and no model invocation", async () => {
    const goal = await createGoal({ deadline: isoDay(-1) });
    const { http, planner, logger } = buildClient();

    const res = await http.post("/api/plans/preview").send({ goalId: goal.id });

    assert.equal(res.status, 400);
    assert.match(res.body.error, /already passed/);
    assert.equal(planner.calls.length, 0);
    assert.ok(logger.lines.some((line) => line.includes("400") && line.includes("no model call")));
  });

  test("over 30 days: 400 and no model invocation", async () => {
    const goal = await createGoal({ deadline: isoDay(30) });
    const { http, planner } = buildClient();

    const res = await http.post("/api/plans/preview").send({ goalId: goal.id });

    assert.equal(res.status, 400);
    assert.match(res.body.error, /at most 30 days; this goal needs 31/);
    assert.equal(planner.calls.length, 0);
  });

  test("exactly 30 days is accepted", async () => {
    const goal = await createGoal({ deadline: isoDay(29) });
    const { http } = buildClient();
    const res = await http.post("/api/plans/preview").send({ goalId: goal.id });
    assert.equal(res.status, 200);
    assert.equal(res.body.days, 30);
  });

  test("the clock is read per request, not at startup", async () => {
    const goal = await createGoal({ deadline: isoDay(1) });
    let now = NOW;
    const { http } = buildClient({ now: () => now });

    assert.equal((await http.post("/api/plans/preview").send({ goalId: goal.id })).body.days, 2);
    now = new Date("2026-12-12T09:00:00Z");
    assert.equal((await http.post("/api/plans/preview").send({ goalId: goal.id })).body.days, 1);
    now = new Date("2026-12-13T00:00:00Z");
    assert.equal((await http.post("/api/plans/preview").send({ goalId: goal.id })).status, 400);
  });

  for (const [label, body] of [
    ["missing goalId", {}],
    ["numeric goalId", { goalId: 42 }],
    ["malformed goalId", { goalId: "not-an-id" }],
    ["12-character string", { goalId: "abcdefghijkl" }],
    ["blank goalId", { goalId: "   " }],
  ]) {
    test(`invalid input (${label}): 400 and no model invocation`, async () => {
      const { http, planner } = buildClient();
      const res = await http.post("/api/plans/preview").send(body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, /goalId/);
      assert.equal(planner.calls.length, 0);
    });
  }

  test("non-object JSON body: 400", async () => {
    const { http } = buildClient();
    const res = await http.post("/api/plans/preview").set("Content-Type", "application/json").send("[1,2]");
    assert.equal(res.status, 400);
  });

  test("malformed JSON: 400 with a short message", async () => {
    const { http } = buildClient();
    const res = await http.post("/api/plans/preview").set("Content-Type", "application/json").send("{bad");
    assert.equal(res.status, 400);
    assert.equal(res.body.error, "The request body must be valid JSON.");
  });

  test("unknown goal id: 404 and no model invocation", async () => {
    const { http, planner } = buildClient();
    const res = await http.post("/api/plans/preview").send({ goalId: new mongoose.Types.ObjectId().toString() });
    assert.equal(res.status, 404);
    assert.equal(res.body.error, "Study goal not found.");
    assert.equal(planner.calls.length, 0);
  });

  for (const [label, answer] of [
    ["empty string", ""],
    ["whitespace only", "  \n\t "],
    ["non-string", null],
  ]) {
    test(`empty model answer (${label}): 502 and nothing saved`, async () => {
      const goal = await createGoal();
      const { http } = buildClient({ planner: fakePlanner(answer) });

      const res = await http.post("/api/plans/preview").send({ goalId: goal.id });

      assert.equal(res.status, 502);
      assert.equal(res.body.error, "The plan could not be generated. Nothing was saved.");
      assert.equal(await StudyPlan.countDocuments(), 0);
    });
  }

  test("model failure: 502 with a generic message, no SDK details, nothing saved", async () => {
    const goal = await createGoal();
    const planner = fakePlanner(() => {
      throw new Error("upstream 503 with secret-looking details");
    });
    const { http } = buildClient({ planner });

    const res = await http.post("/api/plans/preview").send({ goalId: goal.id });

    assert.equal(res.status, 502);
    assert.doesNotMatch(JSON.stringify(res.body), /secret|503/);
    assert.equal(await StudyPlan.countDocuments(), 0);
  });

  test("preview and regenerate create no StudyPlan documents and do not change the goal", async () => {
    const goal = await createGoal();
    const { http, planner, logger } = buildClient();

    const first = await http.post("/api/plans/preview").send({ goalId: goal.id });
    const second = await http.post("/api/plans/preview").send({ goalId: goal.id });

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.notEqual(first.body.previewId, second.body.previewId);
    assert.equal(first.body.goalVersion, second.body.goalVersion);
    assert.equal(planner.calls.length, 2);
    assert.equal(await StudyPlan.countDocuments(), 0);
    assert.ok(logger.lines.filter((line) => line.endsWith("no db write")).length === 2);
  });

  test("database error while loading the goal: 500 with a generic message", async () => {
    const goal = await createGoal();
    const { http, planner } = buildClient();
    const original = mongoose.Model.findById;
    mongoose.Model.findById = () => Promise.reject(Object.assign(new Error("connection reset"), { name: "MongoNetworkError" }));
    try {
      const res = await http.post("/api/plans/preview").send({ goalId: goal.id });
      assert.equal(res.status, 500);
      assert.equal(res.body.error, "A database error occurred. Nothing was changed.");
      assert.equal(planner.calls.length, 0);
    } finally {
      mongoose.Model.findById = original;
    }
  });

  test("the old /api/plans/generate route is gone: 410, no plan created", async () => {
    const goal = await createGoal();
    const { http, planner } = buildClient();
    const res = await http.post("/api/plans/generate").send({ goalId: goal.id });
    assert.equal(res.status, 410);
    assert.match(res.body.error, /preview.*confirm/);
    assert.equal(planner.calls.length, 0);
    assert.equal(await StudyPlan.countDocuments(), 0);
  });
});
