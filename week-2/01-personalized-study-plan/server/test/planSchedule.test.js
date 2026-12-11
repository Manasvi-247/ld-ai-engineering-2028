import { test } from "node:test";
import assert from "node:assert/strict";
import { parseItem, parsePlanSchedule } from "../services/planSchedule.js";

const LIVE_SAMPLE = `Day 1 · 2026-12-11 · 1.5 h
  Learning: Introduction to React Hooks including useState and useEffect (60 min)
  Practice: Build a simple counter and data-fetching component using basic hooks (30 min)

Day 2 · 2026-12-12 · 1.5 h
  Learning: Advanced Hooks like useContext and useReducer for state management (60 min)
  Practice: Refactor the counter application to use useReducer and context (30 min)`;

test("the live model sample parses into two days with labelled, timed items", () => {
  assert.deepEqual(parsePlanSchedule(LIVE_SAMPLE), [
    {
      day: 1,
      date: "2026-12-11",
      hours: 1.5,
      items: [
        { label: "Learning", text: "Introduction to React Hooks including useState and useEffect", minutes: 60 },
        { label: "Practice", text: "Build a simple counter and data-fetching component using basic hooks", minutes: 30 },
      ],
    },
    {
      day: 2,
      date: "2026-12-12",
      hours: 1.5,
      items: [
        { label: "Learning", text: "Advanced Hooks like useContext and useReducer for state management", minutes: 60 },
        { label: "Practice", text: "Refactor the counter application to use useReducer and context", minutes: 30 },
      ],
    },
  ]);
});

test("intro text, extra blank lines and the closing Total line are ignored", () => {
  const text = `Here is your plan!\n\n\nDay 1 · 2026-12-11 · 2 h\n\n\n  Learning: Joins (60 min)\n\n  Practice: Queries (60 min)\n\nTotal: 2 h of 2 h\n`;
  const schedule = parsePlanSchedule(text);
  assert.equal(schedule.length, 1);
  assert.equal(schedule[0].items.length, 2);
  assert.ok(!schedule[0].items.some((item) => /Total/.test(item.text)));
});

test("other labels, items without minutes and unlabelled lines are kept", () => {
  const [day] = parsePlanSchedule(
    "Day 3 · 2026-12-13 · 1.5 h\n  Revision: Hooks quiz (20 min)\n  Review: notes\n  Mini project: routed todo list (45 mins)\n  Self-check: one question per topic - 10 min\n  Rest and recap",
  );
  assert.deepEqual(day.items, [
    { label: "Revision", text: "Hooks quiz", minutes: 20 },
    { label: "Review", text: "notes", minutes: null },
    { label: "Mini project", text: "routed todo list", minutes: 45 },
    { label: "Self-check", text: "one question per topic", minutes: 10 },
    { label: null, text: "Rest and recap", minutes: null },
  ]);
});

test("Markdown bold, bullets, numbering and dash or colon headers are tolerated", () => {
  const text = "**Day 1 - 2026-12-11 - 1.5 hours**\n- **Learning:** useState (60 minutes)\n2. Practice: counter (30 min)\nDay 2: 2026-12-12 (1.5h)\n* Revision: recap (90 min)";
  const schedule = parsePlanSchedule(text);
  assert.deepEqual(
    schedule.map(({ day, date, hours }) => ({ day, date, hours })),
    [
      { day: 1, date: "2026-12-11", hours: 1.5 },
      { day: 2, date: "2026-12-12", hours: 1.5 },
    ],
  );
  assert.deepEqual(schedule[0].items[0], { label: "Learning", text: "useState", minutes: 60 });
  assert.deepEqual(schedule[0].items[1], { label: "Practice", text: "counter", minutes: 30 });
  assert.equal(schedule[1].items[0].label, "Revision");
});

test("missing dates and hours are filled from the server's day list and daily hours", () => {
  const schedule = parsePlanSchedule("Day 1\n  Learning: a (30 min)\nDay 2 · 1 h\n  Practice: b (30 min)", {
    dayDates: ["2026-12-11", "2026-12-12"],
    hoursPerDay: 1.5,
  });
  assert.deepEqual(
    schedule.map(({ date, hours }) => ({ date, hours })),
    [
      { date: "2026-12-11", hours: 1.5 },
      { date: "2026-12-12", hours: 1 },
    ],
  );
});

test("missing dates stay null without a day list; the date in the text wins over the list", () => {
  assert.equal(parsePlanSchedule("Day 1\n  Learning: a")[0].date, null);
  assert.equal(parsePlanSchedule("Day 1 · 2026-12-20\n  Learning: a", { dayDates: ["2026-12-11"] })[0].date, "2026-12-20");
});

test("a repeated day header continues that day; days come back in order", () => {
  const schedule = parsePlanSchedule("Day 2\n  Practice: b\nDay 1\n  Learning: a\nDay 2\n  Revision: c");
  assert.deepEqual(schedule.map((day) => day.day), [1, 2]);
  assert.deepEqual(schedule[1].items.map((item) => item.label), ["Practice", "Revision"]);
});

test("a day with no activities is kept with an empty item list", () => {
  const schedule = parsePlanSchedule("Day 1 · 2026-12-11 · 1 h\nDay 2 · 2026-12-12 · 1 h\n  Learning: a (60 min)");
  assert.equal(schedule.length, 2);
  assert.deepEqual(schedule[0].items, []);
});

test("no Day headers, empty input or non-strings give an empty schedule", () => {
  assert.deepEqual(parsePlanSchedule("Study hooks for a while, then practise."), []);
  assert.deepEqual(parsePlanSchedule(""), []);
  assert.deepEqual(parsePlanSchedule("   \n\n "), []);
  assert.deepEqual(parsePlanSchedule(undefined), []);
  assert.deepEqual(parsePlanSchedule({ text: "Day 1" }), []);
  assert.deepEqual(parsePlanSchedule("Day 0\n  Learning: a\nDay 9999\n  Practice: b"), []);
});

test("values that would break the schema are capped, not rejected", () => {
  const [day] = parsePlanSchedule(`Day 1\n  Learning: ${"x".repeat(1500)} (99999 min)`);
  assert.equal(day.items[0].text.length, 1000);
  assert.equal(day.items[0].minutes, null);
});

test("parseItem: colon inside the text and times written with a dash", () => {
  assert.deepEqual(parseItem("Practice: build App: a router demo (30 min)"), {
    label: "Practice",
    text: "build App: a router demo",
    minutes: 30,
  });
  assert.deepEqual(parseItem("Learning: hooks — 45 min"), { label: "Learning", text: "hooks", minutes: 45 });
});
