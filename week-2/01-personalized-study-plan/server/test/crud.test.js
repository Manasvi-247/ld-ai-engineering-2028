import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import StudyPlan from "../models/StudyPlan.js";
import { buildClient, clearDatabase, createGoal, isoDay, pause, reactGoal, startDatabase } from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

const unknownId = () => new mongoose.Types.ObjectId().toString();

describe("goals", () => {
  test("create, list, edit and delete a goal", async () => {
    const { http } = buildClient();
    const created = await http.post("/api/goals").send(reactGoal());
    assert.equal(created.status, 201);
    assert.equal(created.body.deadline, `${isoDay(4)}T00:00:00.000Z`);

    const list = await http.get("/api/goals");
    assert.equal(list.body.length, 1);

    const edited = await http.patch(`/api/goals/${created.body._id}`).send({ topics: [" Hooks ", "Context"] });
    assert.equal(edited.status, 200);
    assert.deepEqual(edited.body.topics, ["Hooks", "Context"]);

    assert.equal((await http.delete(`/api/goals/${created.body._id}`)).status, 204);
    assert.equal((await http.get("/api/goals")).body.length, 0);
  });

  test("every edit moves updatedAt forward (the preview version)", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    await pause(5);
    const edited = await http.patch(`/api/goals/${goal.id}`).send({ proficiency: "Intermediate" });
    assert.ok(new Date(edited.body.updatedAt) > goal.updatedAt);
  });

  test("validation errors are 400 with a readable message", async () => {
    const { http } = buildClient();
    const noTopics = await http.post("/api/goals").send(reactGoal({ topics: [] }));
    assert.equal(noTopics.status, 400);
    assert.equal(noTopics.body.error, "Add at least one non-empty topic.");

    const badHours = await http.post("/api/goals").send(reactGoal({ hoursPerDay: 0 }));
    assert.equal(badHours.status, 400);

    const badDate = await http.post("/api/goals").send(reactGoal({ deadline: "someday" }));
    assert.equal(badDate.status, 400);
    assert.doesNotMatch(badDate.body.error, /Cast to/);
  });

  test("invalid and unknown ids: 400 / 404", async () => {
    const { http } = buildClient();
    assert.equal((await http.patch("/api/goals/nope").send({ subject: "x" })).status, 400);
    assert.equal((await http.delete("/api/goals/nope")).status, 400);
    assert.equal((await http.patch(`/api/goals/${unknownId()}`).send({ subject: "x" })).status, 404);
    assert.equal((await http.delete(`/api/goals/${unknownId()}`)).status, 404);
  });

  test("a goal with plans cannot be deleted: 409", async () => {
    const goal = await createGoal();
    await StudyPlan.create({ goalId: goal._id, title: "Manual", source: "manual" });
    const { http } = buildClient();
    const res = await http.delete(`/api/goals/${goal.id}`);
    assert.equal(res.status, 409);
    assert.equal(res.body.error, "Delete this goal's plans first.");
  });
});

describe("plans", () => {
  test("manual plans: create (source manual), read, edit tasks, delete", async () => {
    const goal = await createGoal();
    const { http } = buildClient();

    const created = await http
      .post("/api/plans")
      .send({ goalId: goal.id, title: "SQL revision", generatedPlan: "Notes", tasks: [{ title: "Joins" }], source: "ai" });
    assert.equal(created.status, 201);
    assert.equal(created.body.source, "manual", "clients cannot create AI plans through the manual route");

    const listed = await http.get("/api/plans");
    assert.equal(listed.body[0].goalId.subject, "React");

    const id = created.body._id;
    const task = created.body.tasks[0];
    const patched = await http.patch(`/api/plans/${id}`).send({ tasks: [{ ...task, completed: true }] });
    assert.equal(patched.body.tasks[0].completed, true);
    assert.equal((await http.get(`/api/plans/${id}`)).body.title, "SQL revision");

    assert.equal((await http.delete(`/api/plans/${id}`)).status, 204);
    assert.equal(await StudyPlan.countDocuments(), 0);
  });

  test("manual plan errors: 400 invalid goalId, 404 unknown goal, 400 missing title", async () => {
    const goal = await createGoal();
    const { http } = buildClient();
    assert.equal((await http.post("/api/plans").send({ goalId: "x", title: "T" })).status, 400);
    assert.equal((await http.post("/api/plans").send({ goalId: unknownId(), title: "T" })).status, 404);
    assert.equal((await http.post("/api/plans").send({ goalId: goal.id })).status, 400);
  });

  test("plan ids: 400 malformed, 404 unknown", async () => {
    const { http } = buildClient();
    assert.equal((await http.get("/api/plans/123")).status, 400);
    assert.equal((await http.get(`/api/plans/${unknownId()}`)).status, 404);
    assert.equal((await http.patch(`/api/plans/${unknownId()}`).send({ title: "x" })).status, 404);
    assert.equal((await http.delete(`/api/plans/${unknownId()}`)).status, 404);
  });

  test("unknown routes: 404 JSON", async () => {
    const { http } = buildClient();
    const res = await http.get("/api/nothing");
    assert.equal(res.status, 404);
    assert.equal(res.body.error, "Route not found.");
  });
});
