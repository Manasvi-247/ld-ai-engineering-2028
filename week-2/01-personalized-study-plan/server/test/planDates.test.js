import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PLAN_DAYS,
  availableHours,
  evaluatePlanWindow,
  inclusiveUtcDays,
  utcDayStart,
} from "../services/planDates.js";

const NOW = new Date("2026-12-11T10:00:00Z");

test("deadline today counts as one day", () => {
  assert.equal(inclusiveUtcDays(new Date("2026-12-11T00:00:00Z"), NOW), 1);
});

test("deadline four days after today counts five inclusive days", () => {
  assert.equal(inclusiveUtcDays(new Date("2026-12-15T00:00:00Z"), NOW), 5);
});

test("deadline yesterday counts zero days", () => {
  assert.equal(inclusiveUtcDays(new Date("2026-12-10T00:00:00Z"), NOW), 0);
});

test("only the UTC calendar day matters, not the time of day", () => {
  const lateDeadline = new Date("2026-12-15T23:59:59.999Z");
  assert.equal(inclusiveUtcDays(lateDeadline, new Date("2026-12-11T00:00:00.000Z")), 5);
  assert.equal(inclusiveUtcDays(lateDeadline, new Date("2026-12-11T23:59:59.999Z")), 5);
});

test("UTC boundary: one millisecond after midnight UTC is already the next day", () => {
  const deadline = new Date("2026-12-12T00:00:00Z");
  assert.equal(inclusiveUtcDays(deadline, new Date("2026-12-11T23:59:59.999Z")), 2);
  assert.equal(inclusiveUtcDays(deadline, new Date("2026-12-12T00:00:00.000Z")), 1);
});

test("a deadline given with a timezone offset is read as its UTC day", () => {
  // 2026-12-15 23:30 in UTC−05:00 is 2026-12-16 04:30 UTC.
  assert.equal(inclusiveUtcDays(new Date("2026-12-15T23:30:00-05:00"), NOW), 6);
});

test("day counts cross month and year boundaries", () => {
  assert.equal(inclusiveUtcDays(new Date("2027-01-02T00:00:00Z"), new Date("2026-12-30T12:00:00Z")), 4);
  assert.equal(inclusiveUtcDays(new Date("2028-03-01T00:00:00Z"), new Date("2028-02-28T00:00:00Z")), 3);
});

test("utcDayStart drops the time of day", () => {
  assert.equal(utcDayStart(new Date("2026-12-11T18:45:00Z")), Date.UTC(2026, 11, 11));
});

test("availableHours multiplies and rounds to two decimals", () => {
  assert.equal(availableHours(5, 1.5), 7.5);
  assert.equal(availableHours(3, 1.1), 3.3);
  assert.equal(availableHours(1, 0.5), 0.5);
  assert.equal(availableHours(30, 24), 720);
});

test("the brief's React goal: 5 days and a 7.5-hour budget with listed dates", () => {
  const window = evaluatePlanWindow({ deadline: new Date("2026-12-15T00:00:00Z"), hoursPerDay: 1.5 }, NOW);
  assert.deepEqual(window, {
    ok: true,
    days: 5,
    availableHours: 7.5,
    startDate: "2026-12-11",
    endDate: "2026-12-15",
    dayDates: ["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"],
  });
});

test("deadline today gives a one-day window", () => {
  const window = evaluatePlanWindow({ deadline: new Date("2026-12-11T00:00:00Z"), hoursPerDay: 2 }, NOW);
  assert.equal(window.ok, true);
  assert.equal(window.days, 1);
  assert.equal(window.availableHours, 2);
  assert.deepEqual(window.dayDates, ["2026-12-11"]);
});

test("a past deadline is rejected with a clear message", () => {
  const window = evaluatePlanWindow({ deadline: new Date("2026-12-10T00:00:00Z"), hoursPerDay: 1 }, NOW);
  assert.equal(window.ok, false);
  assert.match(window.error, /2026-12-10.*already passed/);
});

test("exactly 30 days is allowed; 31 is rejected", () => {
  const thirty = evaluatePlanWindow({ deadline: new Date("2027-01-09T00:00:00Z"), hoursPerDay: 1 }, NOW);
  assert.equal(thirty.ok, true);
  assert.equal(thirty.days, MAX_PLAN_DAYS);
  const thirtyOne = evaluatePlanWindow({ deadline: new Date("2027-01-10T00:00:00Z"), hoursPerDay: 1 }, NOW);
  assert.equal(thirtyOne.ok, false);
  assert.match(thirtyOne.error, /at most 30 days; this goal needs 31/);
});

test("invalid deadlines and hours are rejected, invalid now throws", () => {
  assert.equal(evaluatePlanWindow({ deadline: "not a date", hoursPerDay: 1 }, NOW).ok, false);
  assert.equal(evaluatePlanWindow({ deadline: NOW, hoursPerDay: 0 }, NOW).ok, false);
  assert.equal(evaluatePlanWindow({ deadline: NOW, hoursPerDay: Number.NaN }, NOW).ok, false);
  assert.throws(() => evaluatePlanWindow({ deadline: NOW, hoursPerDay: 1 }, "nope"), TypeError);
});

test("ISO date strings work as deadlines", () => {
  assert.equal(evaluatePlanWindow({ deadline: "2026-12-15", hoursPerDay: 1.5 }, NOW).days, 5);
});
