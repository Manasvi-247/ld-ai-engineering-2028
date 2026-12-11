import mongoose from "mongoose";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";

async function countByProfile(Model, profileIds) {
  const match = profileIds ? [{ $match: { profileId: { $in: profileIds } } }] : [];
  return Model.aggregate([...match, { $group: { _id: "$profileId", count: { $sum: 1 }, last: { $max: "$createdAt" } } }]);
}

// Set and review counts per profile, plus the time of the latest activity, computed in
// MongoDB with two $group stages rather than by loading every document.
export async function activityByProfile(profileIds) {
  const ids = profileIds?.map((id) => new mongoose.Types.ObjectId(String(id)));
  const [sets, reviews] = await Promise.all([countByProfile(PracticeSet, ids), countByProfile(AnswerReview, ids)]);
  const activity = new Map();
  const entry = (id) => {
    const key = String(id);
    if (!activity.has(key)) activity.set(key, { setCount: 0, reviewCount: 0, last: null });
    return activity.get(key);
  };
  for (const row of sets) Object.assign(entry(row._id), { setCount: row.count, last: row.last });
  for (const row of reviews) {
    const item = entry(row._id);
    item.reviewCount = row.count;
    if (!item.last || row.last > item.last) item.last = row.last;
  }
  return activity;
}

export function withActivity(profile, activity) {
  const { setCount = 0, reviewCount = 0, last = null } = activity.get(String(profile._id)) ?? {};
  const created = new Date(profile.createdAt);
  return { ...profile, setCount, reviewCount, lastActivityAt: last && last > created ? last : created };
}
