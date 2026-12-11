import dayjs from "dayjs";

const DAY_MS = 24 * 60 * 60 * 1000;

// Deadlines are stored as midnight UTC, so they are always shown as UTC calendar days.
export function formatDay(value, pattern = "ddd D MMM YYYY") {
  return value ? dayjs.utc(value).format(pattern) : "";
}

export function formatTime(value) {
  return value ? dayjs(value).format("HH:mm") : "";
}

// Display hint only; the server decides whether a plan can be generated.
export function daysUntil(deadline, now = new Date()) {
  const due = dayjs.utc(deadline);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((Date.UTC(due.year(), due.month(), due.date()) - today) / DAY_MS);
}

export function hours(value) {
  return `${Number(value)} h`;
}

export function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function goalLabel(goal) {
  return `${goal.subject} · ${goal.topics.join(", ")}`;
}

// AI plans with a planner sheet count days; manual plans count tasks.
export function planProgress(plan) {
  const units = plan.schedule?.length ? plan.schedule : plan.tasks ?? [];
  const total = units.length;
  const done = units.filter((unit) => unit.completed).length;
  return {
    total,
    done,
    unit: plan.schedule?.length ? "day" : "task",
    percent: total ? Math.round((done / total) * 100) : 0,
  };
}
