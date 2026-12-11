import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import StudyPlan from "../models/StudyPlan.js";
import { buildClient, clearDatabase, createGoal, fakePlanner, startDatabase } from "./helpers.js";

const MODEL_TEXT = `Day 1 · 2026-12-11 · 1.5 h
  Learning: Hooks (60 min)
  Practice: Counter (30 min)

Day 2 · 2026-12-12 · 1.5 h
  Learning: Routing (60 min)
  Practice: Two-page app (30 min)

Total: 3 h of 7.5 h`;

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

async function preview(http, goal) {
  const res = await http.post("/api/plans/preview").send({ goalId: goal.id });
  assert.equal(res.status, 200);
  return res.body;
}

async function confirm(http, body) {
  return http.post("/api/plans/confirm").send({
    goalId: body.goalId,
    goalVersion: body.goalVersion,
    generatedPlan: body.generatedPlan,
    previewId: body.previewId,
    ...body.extra,
  });
}

describe("planner sheet schedule", () => {
  test("preview returns the schedule parsed on the server", async () => {
    const goal = await createGoal();
    const { http, logger } = buildClient({ planner: fakePlanner(MODEL_TEXT) });

    const body = await preview(http, goal);

    assert.equal(body.schedule.length, 2);
    assert.deepEqual(body.schedule[0], {
      day: 1,
      date: "2026-12-11",
      hours: 1.5,
      items: [
        { label: "Learning", text: "Hooks", minutes: 60 },
        { label: "Practice", text: "Counter", minutes: 30 },
      ],
    });
    assert.ok(logger.lines.some((line) => line.includes("2 days parsed · no db write")));
    assert.equal(await StudyPlan.countDocuments(), 0);
  });

  test("unstructured model text gives an empty schedule but a normal preview", async () => {
    const goal = await createGoal();
    const { http } = buildClient({ planner: fakePlanner("Study a bit every day and practise.") });
    const body = await preview(http, goal);
    assert.deepEqual(body.schedule, []);
    assert.equal(body.generatedPlan, "Study a bit every day and practise.");
  });

  test("confirm re-parses the approved text and ignores a client-sent schedule", async () => {
    const goal = await createGoal();
    const { http } = buildClient({ planner: fakePlanner(MODEL_TEXT) });
    const body = await preview(http, goal);

    const forged = [{ day: 1, date: "1999-01-01", hours: 24, items: [{ label: "Hack", text: "x", minutes: 9 }], completed: true }];
    const res = await confirm(http, { ...body, extra: { schedule: forged } });

    assert.equal(res.status, 201);
    assert.equal(res.body.generatedPlan, MODEL_TEXT);
    assert.equal(res.body.schedule.length, 2);
    assert.deepEqual(res.body.schedule.map((day) => day.completed), [false, false]);
    assert.equal(res.body.schedule[0].date, "2026-12-11");
    const stored = await StudyPlan.findById(res.body._id).lean();
    assert.equal(stored.schedule[0].items[0].label, "Learning");
    assert.ok(!JSON.stringify(stored).includes("1999-01-01"));
  });

  test("confirm parses the student's edited text, not the original preview", async () => {
    const goal = await createGoal();
    const { http } = buildClient({ planner: fakePlanner(MODEL_TEXT) });
    const body = await preview(http, goal);
    const res = await confirm(http, { ...body, generatedPlan: "Day 1\n  Revision: Everything (90 min)" });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.schedule, [
      { day: 1, date: "2026-12-11", hours: 1.5, items: [{ label: "Revision", text: "Everything", minutes: 90 }], completed: false },
    ]);
  });

  test("manual plans keep tasks and have an empty schedule", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const res = await http.post("/api/plans").send({ goalId: goal.id, title: "Manual", generatedPlan: MODEL_TEXT, tasks: [{ title: "A" }] });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.schedule, []);
    assert.equal(res.body.tasks.length, 1);
  });

  test("editing an AI plan's text re-parses the schedule and keeps completed days", async () => {
    const goal = await createGoal();
    const { http } = buildClient({ planner: fakePlanner(MODEL_TEXT) });
    const saved = (await confirm(http, await preview(http, goal))).body;
    await http.patch(`/api/plans/${saved._id}/days/1`).send({ completed: true });

    const edited = await http
      .patch(`/api/plans/${saved._id}`)
      .send({ generatedPlan: `${MODEL_TEXT.split("\n\nTotal")[0]}\n\nDay 3\n  Revision: Recap (45 min)` });

    assert.equal(edited.status, 200);
    assert.deepEqual(edited.body.schedule.map((day) => [day.day, day.completed]), [[1, true], [2, false], [3, false]]);
  });
});

describe("PATCH /api/plans/:id/days/:day", () => {
  async function savedPlan() {
    const goal = await createGoal();
    const client = buildClient({ planner: fakePlanner(MODEL_TEXT) });
    const plan = (await confirm(client.http, await preview(client.http, goal))).body;
    return { ...client, plan };
  }

  test("marks a day complete and back, logging each change", async () => {
    const { http, logger, plan } = await savedPlan();

    const done = await http.patch(`/api/plans/${plan._id}/days/2`).send({ completed: true });
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.schedule.map((day) => day.completed), [false, true]);
    assert.equal(done.body.goalId.subject, "React");
    assert.ok(logger.lines.includes(`[plans] day 2 of ${plan._id} → done`));

    const undone = await http.patch(`/api/plans/${plan._id}/days/2`).send({ completed: false });
    assert.deepEqual(undone.body.schedule.map((day) => day.completed), [false, false]);
    assert.ok(logger.lines.includes(`[plans] day 2 of ${plan._id} → not done`));
  });

  for (const [label, day, body] of [
    ["day 0", "0", { completed: true }],
    ["negative day", "-1", { completed: true }],
    ["fractional day", "1.5", { completed: true }],
    ["non-numeric day", "two", { completed: true }],
    ["missing completed", "1", {}],
    ["string completed", "1", { completed: "true" }],
  ]) {
    test(`400 for ${label}`, async () => {
      const { http, plan } = await savedPlan();
      const res = await http.patch(`/api/plans/${plan._id}/days/${day}`).send(body);
      assert.equal(res.status, 400);
      assert.deepEqual((await StudyPlan.findById(plan._id)).schedule.map((d) => d.completed), [false, false]);
    });
  }

  test("400 for a malformed plan id", async () => {
    const { http } = buildClient();
    assert.equal((await http.patch("/api/plans/nope/days/1").send({ completed: true })).status, 400);
  });

  test("404 for an unknown plan or a day the plan does not have", async () => {
    const { http, plan } = await savedPlan();
    const unknown = await http
      .patch(`/api/plans/${new mongoose.Types.ObjectId()}/days/1`)
      .send({ completed: true });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.error, "Plan not found.");

    const missingDay = await http.patch(`/api/plans/${plan._id}/days/9`).send({ completed: true });
    assert.equal(missingDay.status, 404);
    assert.equal(missingDay.body.error, "Day 9 is not part of this plan.");
  });
});
