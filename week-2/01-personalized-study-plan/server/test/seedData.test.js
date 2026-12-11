import { test } from "node:test";
import assert from "node:assert/strict";
import { seedGoals } from "../scripts/seedData.js";
import { evaluatePlanWindow } from "../services/planDates.js";

const NOW = new Date("2026-12-11T22:30:00Z");

test("the seeded React goal is the brief's starter goal: 5 days, 7.5 h", () => {
  const react = seedGoals(NOW).find((goal) => goal.subject === "React");
  assert.deepEqual(react.topics, ["Hooks", "Routing", "Redux"]);
  assert.equal(react.hoursPerDay, 1.5);
  assert.equal(react.proficiency, "Beginner");
  const window = evaluatePlanWindow(react, NOW);
  assert.equal(window.days, 5);
  assert.equal(window.availableHours, 7.5);
});

test("the other seeded goals cover deadline today, past deadline and over 30 days", () => {
  const days = Object.fromEntries(
    seedGoals(NOW).map((goal) => [goal.subject, evaluatePlanWindow(goal, NOW)]),
  );
  assert.equal(days["Git workflow"].days, 1);
  assert.equal(days.SQL.days, 10);
  assert.equal(days["Statistics refresher"].ok, false);
  assert.equal(days["System design"].ok, false);
});

test("seed subjects are unique so the upsert is idempotent", () => {
  const subjects = seedGoals(NOW).map((goal) => goal.subject);
  assert.equal(new Set(subjects).size, subjects.length);
});
