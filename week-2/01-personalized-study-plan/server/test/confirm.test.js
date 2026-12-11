import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";
import { NOW, buildClient, clearDatabase, createGoal, isoDay, pause, startDatabase } from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

async function previewFor(http, goal) {
  const res = await http.post("/api/plans/preview").send({ goalId: goal.id });
  assert.equal(res.status, 200);
  return res.body;
}

function confirmBody(preview, overrides = {}) {
  return {
    goalId: preview.goalId,
    goalVersion: preview.goalVersion,
    generatedPlan: preview.generatedPlan,
    previewId: preview.previewId,
    ...overrides,
  };
}

describe("POST /api/plans/confirm", () => {
  test("confirm a preview: 201, exactly one plan with the right goalId, text and source ai", async () => {
    const goal = await createGoal();
    const { http, planner, logger } = buildClient();
    const preview = await previewFor(http, goal);

    const res = await http.post("/api/plans/confirm").send(confirmBody(preview));

    assert.equal(res.status, 201);
    assert.equal(res.body.goalId, goal.id);
    assert.equal(res.body.source, "ai");
    assert.equal(res.body.generatedPlan, preview.generatedPlan);
    assert.equal(res.body.title, "React study plan (5 days)");
    assert.deepEqual(res.body.tasks, []);
    assert.equal(res.body.previewId, preview.previewId);
    assert.equal(planner.calls.length, 1, "confirm must not call the model again");

    const plans = await StudyPlan.find();
    assert.equal(plans.length, 1);
    assert.equal(plans[0].goalId.toString(), goal.id);
    assert.equal(plans[0].source, "ai");
    assert.ok(logger.lines.some((line) => line.includes(`StudyPlan ${plans[0].id} created`)));
    assert.ok(logger.lines.includes("[db] StudyPlan count: 1"));
  });

  test("the student may edit the draft and the title before saving", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const preview = await previewFor(http, goal);

    const res = await http
      .post("/api/plans/confirm")
      .send(confirmBody(preview, { generatedPlan: "  Edited plan text  ", title: "  My React week " }));

    assert.equal(res.status, 201);
    assert.equal(res.body.generatedPlan, "Edited plan text");
    assert.equal(res.body.title, "My React week");
  });

  test("previewId is optional; a blank title falls back to the default", async () => {
    const goal = await createGoal({ deadline: isoDay(0), subject: "Git" });
    const { http } = buildClient();
    const preview = await previewFor(http, goal);

    const res = await http.post("/api/plans/confirm").send(confirmBody(preview, { previewId: undefined, title: "  " }));

    assert.equal(res.status, 201);
    assert.equal(res.body.title, "Git study plan (1 day)");
    assert.equal(res.body.previewId, undefined);
  });

  test("goal edited after preview: 409 stale, nothing saved, a fresh preview works", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const preview = await previewFor(http, goal);

    await pause(5);
    const edit = await http.patch(`/api/goals/${goal.id}`).send({ hoursPerDay: 2 });
    assert.equal(edit.status, 200);
    assert.notEqual(edit.body.updatedAt, preview.goalVersion);

    const stale = await http.post("/api/plans/confirm").send(confirmBody(preview));
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error, "This goal changed after the preview. Generate a fresh preview.");
    assert.equal(stale.body.goalVersion, edit.body.updatedAt);
    assert.equal(await StudyPlan.countDocuments(), 0);

    const fresh = await previewFor(http, goal);
    assert.equal(fresh.availableHours, 10);
    const saved = await http.post("/api/plans/confirm").send(confirmBody(fresh));
    assert.equal(saved.status, 201);
    assert.equal(await StudyPlan.countDocuments(), 1);
  });

  test("a goalVersion that is valid ISO but not the current one: 409", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const preview = await previewFor(http, goal);
    const res = await http
      .post("/api/plans/confirm")
      .send(confirmBody(preview, { goalVersion: "2020-01-01T00:00:00.000Z" }));
    assert.equal(res.status, 409);
  });

  test("bonus: confirming the same previewId twice creates one plan and returns 409 with its id", async () => {
    const goal = await createGoal();
    const { http, logger } = buildClient();
    const preview = await previewFor(http, goal);

    const first = await http.post("/api/plans/confirm").send(confirmBody(preview));
    const second = await http.post("/api/plans/confirm").send(confirmBody(preview, { title: "Another title" }));

    assert.equal(first.status, 201);
    assert.equal(second.status, 409);
    assert.equal(second.body.error, "This preview has already been saved.");
    assert.equal(second.body.planId, first.body._id);
    assert.equal(await StudyPlan.countDocuments(), 1);
    assert.ok(logger.lines.some((line) => line.includes("409 previewId already saved")));
  });

  test("bonus: two simultaneous confirms of one preview still create one plan", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const preview = await previewFor(http, goal);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => http.post("/api/plans/confirm").send(confirmBody(preview))),
    );

    const statuses = results.map((res) => res.status).sort();
    assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
    assert.equal(await StudyPlan.countDocuments(), 1);
    const created = results.find((res) => res.status === 201).body._id;
    for (const res of results.filter((r) => r.status === 409)) assert.equal(res.body.planId, created);
  });

  test("bonus: the unique index itself rejects a duplicate previewId", async () => {
    const goal = await createGoal();
    const previewId = "3f1c2a4e-9b7d-4c1e-8a2b-1234567890ab";
    await StudyPlan.create({ goalId: goal._id, title: "A", generatedPlan: "x", source: "ai", previewId });
    await assert.rejects(
      StudyPlan.create({ goalId: goal._id, title: "B", generatedPlan: "y", source: "ai", previewId }),
      (error) => error.code === 11000,
    );
    await StudyPlan.create({ goalId: goal._id, title: "Manual 1", source: "manual" });
    await StudyPlan.create({ goalId: goal._id, title: "Manual 2", source: "manual" });
    assert.equal(await StudyPlan.countDocuments(), 3, "plans without previewId are not affected");
  });

  test("two different previews of one goal can both be saved", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const a = await previewFor(http, goal);
    const b = await previewFor(http, goal);
    assert.equal((await http.post("/api/plans/confirm").send(confirmBody(a))).status, 201);
    assert.equal((await http.post("/api/plans/confirm").send(confirmBody(b))).status, 201);
    assert.equal(await StudyPlan.countDocuments(), 2);
  });

  test("date rules are revalidated on confirm: deadline passed since the preview → 400", async () => {
    const goal = await createGoal({ deadline: isoDay(0) });
    let now = NOW;
    const { http } = buildClient({ now: () => now });
    const preview = await previewFor(http, goal);

    now = new Date("2026-12-12T08:00:00Z");
    const res = await http.post("/api/plans/confirm").send(confirmBody(preview));

    assert.equal(res.status, 400);
    assert.match(res.body.error, /already passed/);
    assert.equal(await StudyPlan.countDocuments(), 0);
  });

  test("unknown goal id: 404", async () => {
    const { http } = buildClient();
    const res = await http.post("/api/plans/confirm").send({
      goalId: new mongoose.Types.ObjectId().toString(),
      goalVersion: "2026-12-11T09:00:00.000Z",
      generatedPlan: "Day 1",
    });
    assert.equal(res.status, 404);
    assert.equal(await StudyPlan.countDocuments(), 0);
  });

  test("goal deleted after preview: 404", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const preview = await previewFor(http, goal);
    await StudyGoal.findByIdAndDelete(goal.id);
    const res = await http.post("/api/plans/confirm").send(confirmBody(preview));
    assert.equal(res.status, 404);
  });

  const valid = {
    goalId: "64f000000000000000000001",
    goalVersion: "2026-12-11T09:00:00.000Z",
    generatedPlan: "Day 1",
  };
  for (const [label, body, pattern] of [
    ["missing body fields", {}, /goalId/],
    ["malformed goalId", { ...valid, goalId: "123" }, /goalId/],
    ["missing goalVersion", { ...valid, goalVersion: undefined }, /goalVersion/],
    ["non-ISO goalVersion", { ...valid, goalVersion: "yesterday" }, /goalVersion/],
    ["date-only goalVersion", { ...valid, goalVersion: "2026-12-11" }, /goalVersion/],
    ["impossible goalVersion", { ...valid, goalVersion: "2026-13-45T99:00:00.000Z" }, /goalVersion/],
    ["missing generatedPlan", { ...valid, generatedPlan: undefined }, /generatedPlan/],
    ["blank generatedPlan", { ...valid, generatedPlan: "   \n " }, /generatedPlan/],
    ["non-string generatedPlan", { ...valid, generatedPlan: ["Day 1"] }, /generatedPlan/],
    ["generatedPlan over 50,000 characters", { ...valid, generatedPlan: "x".repeat(50_001) }, /50,000/],
    ["malformed previewId", { ...valid, previewId: "abc" }, /previewId/],
    ["non-string title", { ...valid, title: 7 }, /title/],
    ["title over 120 characters", { ...valid, title: "t".repeat(121) }, /title/],
  ]) {
    test(`invalid input (${label}): 400, nothing saved`, async () => {
      const { http } = buildClient();
      const res = await http.post("/api/plans/confirm").send(body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, pattern);
      assert.equal(await StudyPlan.countDocuments(), 0);
    });
  }

  test("exactly 50,000 characters is accepted", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const preview = await previewFor(http, goal);
    const res = await http.post("/api/plans/confirm").send(confirmBody(preview, { generatedPlan: "x".repeat(50_000) }));
    assert.equal(res.status, 201);
  });

  test("database error while saving: 500 with a generic message", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    const preview = await previewFor(http, goal);
    const original = StudyPlan.create;
    StudyPlan.create = () => Promise.reject(Object.assign(new Error("write failed"), { name: "MongoServerError" }));
    try {
      const res = await http.post("/api/plans/confirm").send(confirmBody(preview));
      assert.equal(res.status, 500);
      assert.equal(res.body.error, "A database error occurred. Nothing was changed.");
    } finally {
      StudyPlan.create = original;
    }
    assert.equal(await StudyPlan.countDocuments(), 0);
  });
});
