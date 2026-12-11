import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";
import { VERDICTS } from "../prompts/rubrics.js";

const RECENT_LIMIT = 5;

export async function getOverview(req, res) {
  const [profiles, practiceSets, reviews, verdictRows, recent] = await Promise.all([
    InterviewProfile.countDocuments(),
    PracticeSet.countDocuments(),
    AnswerReview.countDocuments(),
    AnswerReview.aggregate([{ $group: { _id: "$sections.verdict", count: { $sum: 1 } } }]),
    AnswerReview.find().sort({ createdAt: -1, _id: -1 }).limit(RECENT_LIMIT).lean(),
  ]);

  // Every verdict is present, at 0 when unused, so the client never has to guess.
  const verdicts = Object.fromEntries(VERDICTS.map((v) => [v, verdictRows.find((row) => row._id === v)?.count ?? 0]));

  const owners = await InterviewProfile.find(
    { _id: { $in: recent.map((r) => r.profileId) } },
    { role: 1, experienceLevel: 1 },
  ).lean();
  const byId = new Map(owners.map((p) => [String(p._id), p]));
  const recentReviews = recent.map((review) => ({ ...review, profile: byId.get(String(review.profileId)) ?? null }));

  res.json({ profiles, practiceSets, reviews, verdicts, recentReviews });
}
