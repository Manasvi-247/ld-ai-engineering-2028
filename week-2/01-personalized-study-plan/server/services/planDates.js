// Deterministic calendar rules for AI study plans. Pure functions: no database, no model,
// and "now" is always passed in so tests can pin the clock.

export const MAX_PLAN_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

function toValidDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Midnight UTC of the calendar day that contains `date`, as epoch milliseconds.
export function utcDayStart(date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function toIsoDay(epochMs) {
  return new Date(epochMs).toISOString().slice(0, 10);
}

// Inclusive count of UTC calendar days from today to the deadline:
// deadline today → 1, deadline four days after today → 5, deadline yesterday → 0.
export function inclusiveUtcDays(deadline, now) {
  return Math.round((utcDayStart(deadline) - utcDayStart(now)) / DAY_MS) + 1;
}

// Rounded to 2 decimals so 3 × 1.1 h reads 3.3, not 3.3000000000000003.
export function availableHours(days, hoursPerDay) {
  return Math.round(days * hoursPerDay * 100) / 100;
}

// Checks a goal's deadline and hours against the plan rules and returns either
// { ok: true, days, availableHours, startDate, endDate, dayDates } or { ok: false, error }.
export function evaluatePlanWindow({ deadline, hoursPerDay }, now) {
  const today = toValidDate(now);
  const due = toValidDate(deadline);
  if (!today) throw new TypeError("evaluatePlanWindow needs a valid 'now'");
  if (!due) return { ok: false, error: "The goal has no valid deadline." };
  if (typeof hoursPerDay !== "number" || !Number.isFinite(hoursPerDay) || hoursPerDay <= 0) {
    return { ok: false, error: "The goal has no valid daily study time." };
  }

  const days = inclusiveUtcDays(due, today);
  if (days < 1) {
    return {
      ok: false,
      error: `The goal's deadline (${toIsoDay(utcDayStart(due))}) has already passed. Set a deadline of today or later.`,
    };
  }
  if (days > MAX_PLAN_DAYS) {
    return {
      ok: false,
      error: `AI plans cover at most ${MAX_PLAN_DAYS} days; this goal needs ${days}. Move the deadline closer.`,
    };
  }

  const start = utcDayStart(today);
  const dayDates = Array.from({ length: days }, (_, i) => toIsoDay(start + i * DAY_MS));
  return {
    ok: true,
    days,
    availableHours: availableHours(days, hoursPerDay),
    startDate: dayDates[0],
    endDate: dayDates[days - 1],
    dayDates,
  };
}
