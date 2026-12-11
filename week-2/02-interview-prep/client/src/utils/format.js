import dayjs from "dayjs";

export function formatDateTime(value) {
  return value ? dayjs(value).format("D MMM YYYY, HH:mm") : "";
}

export function formatShort(value) {
  return value ? dayjs(value).format("D MMM, HH:mm") : "";
}

export function fromNow(value) {
  return value ? dayjs(value).fromNow() : "";
}

export function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// Mongo references arrive either as an id string or, when populated, as an object.
export function idOf(ref) {
  if (!ref) return "";
  return typeof ref === "object" ? ref._id ?? ref.id ?? "" : String(ref);
}

export function profileLabel(profile) {
  if (!profile) return "";
  return `${profile.role} · ${profile.experienceLevel} · ${(profile.topics ?? []).join(", ")}`;
}

export const VERDICT_KIND = { Correct: "correct", "Partially correct": "partial", Incorrect: "incorrect" };

export function capitalise(word = "") {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
