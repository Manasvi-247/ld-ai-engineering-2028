import mongoose from "mongoose";
import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";
import { reviewStateBySubmission, reviewStatusOf } from "../services/reviewState.service.js";

const RECENT_LIMIT = 5;

// The three work-queue counts partition every submission: no review yet, drafts only, or an
// approved review.
function queueCounts(submissionIds, states) {
  const counts = { needsDraft: 0, draftReady: 0, approved: 0 };
  const key = { none: "needsDraft", draft: "draftReady", approved: "approved" };
  for (const id of submissionIds) {
    const state = states.get(String(id)) ?? { reviewCount: 0, approvedCount: 0 };
    counts[key[reviewStatusOf(state)]] += 1;
  }
  return counts;
}

// The latest events of three kinds, merged and cut to five: submission added, draft
// generated, review approved.
async function recentActivity() {
  const [submissions, drafts, approvals] = await Promise.all([
    Submission.find({}, { projectName: 1, studentLabel: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(RECENT_LIMIT).lean(),
    Review.find({}, { submission: 1, attempt: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(RECENT_LIMIT).lean(),
    Review.find({ status: "approved" }, { submission: 1, attempt: 1, approvedAt: 1 })
      .sort({ approvedAt: -1 })
      .limit(RECENT_LIMIT)
      .lean(),
  ]);

  const events = [
    ...submissions.map((s) => ({ type: "submission_created", at: s.createdAt, submissionId: s._id })),
    ...drafts.map((r) => ({ type: "draft_generated", at: r.createdAt, submissionId: r.submission, reviewId: r._id, attempt: r.attempt })),
    ...approvals.map((r) => ({ type: "review_approved", at: r.approvedAt, submissionId: r.submission, reviewId: r._id, attempt: r.attempt })),
  ]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, RECENT_LIMIT);

  const ids = [...new Set(events.map((e) => String(e.submissionId)))].map((id) => new mongoose.Types.ObjectId(id));
  const names = await Submission.find({ _id: { $in: ids } }, { projectName: 1, studentLabel: 1 }).lean();
  const byId = new Map(names.map((s) => [String(s._id), s]));
  return events.map((e) => ({
    ...e,
    projectName: byId.get(String(e.submissionId))?.projectName ?? null,
    studentLabel: byId.get(String(e.submissionId))?.studentLabel ?? "",
  }));
}

export async function getOverview(req, res) {
  const [rubrics, submissionIds, states, recent] = await Promise.all([
    Rubric.countDocuments(),
    Submission.distinct("_id"),
    reviewStateBySubmission(),
    recentActivity(),
  ]);
  res.json({ rubrics, submissions: submissionIds.length, ...queueCounts(submissionIds, states), recent });
}
