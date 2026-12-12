import mongoose from "mongoose";
import Review from "../models/Review.js";

const EMPTY = { reviewCount: 0, draftCount: 0, approvedCount: 0, lastReviewAt: null };

// Review counts per submission, computed in MongoDB with one $group instead of loading
// every review.
export async function reviewStateBySubmission(submissionIds) {
  const match = submissionIds
    ? [{ $match: { submission: { $in: submissionIds.map((id) => new mongoose.Types.ObjectId(String(id))) } } }]
    : [];
  const rows = await Review.aggregate([
    ...match,
    {
      $group: {
        _id: "$submission",
        reviewCount: { $sum: 1 },
        draftCount: { $sum: { $cond: [{ $eq: ["$status", "draft"] }, 1, 0] } },
        approvedCount: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
        lastReviewAt: { $max: "$createdAt" },
      },
    },
  ]);
  return new Map(rows.map(({ _id, ...state }) => [String(_id), state]));
}

// "approved" wins over newer comparison drafts: once a review is released the submission is
// done, whatever drafts are generated afterwards.
export function reviewStatusOf(state) {
  if (state.approvedCount > 0) return "approved";
  if (state.reviewCount > 0) return "draft";
  return "none";
}

export function withReviewState(submission, states) {
  const state = states.get(String(submission._id)) ?? EMPTY;
  return { ...submission, ...state, reviewStatus: reviewStatusOf(state) };
}
