const DAY_MS = 24 * 60 * 60 * 1000;

// Deadline as midnight UTC, `offsetDays` calendar days after the UTC day of `now`.
export function utcDeadline(now, offsetDays) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + offsetDays * DAY_MS);
}

// Synthetic goals only. The first is the brief's starter goal; the rest cover the
// deadline-today case and the two date rules that must fail before any model call.
export function seedGoals(now) {
  return [
    { subject: "React", topics: ["Hooks", "Routing", "Redux"], deadline: utcDeadline(now, 4), hoursPerDay: 1.5, proficiency: "Beginner", status: "active" },
    { subject: "Git workflow", topics: ["Branching", "Rebasing", "Pull requests"], deadline: utcDeadline(now, 0), hoursPerDay: 2, proficiency: "Intermediate", status: "active" },
    { subject: "SQL", topics: ["Joins", "Indexes", "Window functions"], deadline: utcDeadline(now, 9), hoursPerDay: 1, proficiency: "Intermediate", status: "active" },
    { subject: "Statistics refresher", topics: ["Probability", "Distributions"], deadline: utcDeadline(now, -2), hoursPerDay: 1, proficiency: "Beginner", status: "active" },
    { subject: "System design", topics: ["Caching", "Queues", "Sharding"], deadline: utcDeadline(now, 45), hoursPerDay: 1, proficiency: "Advanced", status: "active" },
  ];
}
