import dayjs from "dayjs";

export function formatDateTime(value) {
  return value ? dayjs(value).format("D MMM YYYY, HH:mm") : "";
}

export function fromNow(value) {
  return value ? dayjs(value).fromNow() : "";
}

export function plural(count, word, many = `${word}s`) {
  return `${count} ${count === 1 ? word : many}`;
}

// Mongo references arrive either as an id string or, when populated, as an object.
export function idOf(ref) {
  if (!ref) return "";
  return typeof ref === "object" ? ref._id ?? ref.id ?? "" : String(ref);
}

export const DRAFT_LIMIT = 3;

function latestOf(...dates) {
  return dates.filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0];
}

// One place that reads a submission list item, so the screens agree on where it sits in the flow.
export function describeSubmission(item) {
  const latest = item.reviewStatus ?? "none";
  const reviewCount = item.reviewCount ?? 0;
  let queue = "needsDraft";
  if (item.status === "reviewed" || latest === "approved") queue = "approved";
  else if (latest === "draft" || reviewCount > 0) queue = "draftReady";
  return {
    id: item._id,
    projectName: item.projectName,
    studentLabel: item.studentLabel || "",
    rubricTitle: item.rubric?.title ?? item.rubricTitle ?? "",
    rubricId: idOf(item.rubric ?? item.rubricId),
    status: item.status ?? "pending",
    latest,
    reviewCount,
    queue,
    summaryOnly: item.codeLength === 0,
    updatedAt: latestOf(item.lastReviewAt, item.updatedAt, item.createdAt),
  };
}

export const QUEUES = {
  needsDraft: { label: "Needs a draft", action: "Generate draft" },
  draftReady: { label: "Draft ready to review", action: "Review draft" },
  approved: { label: "Approved", action: "View feedback" },
};

export function countChars(text = "") {
  return text.trim().length;
}
