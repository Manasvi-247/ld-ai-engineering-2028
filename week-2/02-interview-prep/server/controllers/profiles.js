import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";
import { activityByProfile, withActivity } from "../services/activity.service.js";
import { parseProfileBody, parseRubricFilter } from "../services/validation.js";

export const PROFILE_NOT_FOUND = "Interview profile not found.";
const NEWEST_FIRST = { createdAt: -1, _id: -1 };

export function createProfilesController({ logger }) {
  async function createProfile(req, res) {
    const parsed = parseProfileBody(req.body);
    if (parsed.error) {
      logger.info("profiles", `create → 400 ${parsed.error}`);
      return res.status(400).json({ error: parsed.error });
    }
    const profile = await InterviewProfile.create(parsed.value);
    logger.info("profiles", `created ${profile.id} ${profile.role} · ${profile.experienceLevel}`);
    return res.status(201).json(profile);
  }

  async function listProfiles(req, res) {
    const [profiles, activity] = await Promise.all([InterviewProfile.find().lean(), activityByProfile()]);
    const rows = profiles
      .map((profile) => withActivity(profile, activity))
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt || b.createdAt - a.createdAt);
    return res.json(rows);
  }

  async function getProfile(req, res) {
    const profile = await InterviewProfile.findById(req.params.id).lean();
    if (!profile) return res.status(404).json({ error: PROFILE_NOT_FOUND });
    return res.json(withActivity(profile, await activityByProfile([profile._id])));
  }

  async function listPracticeSets(req, res) {
    if (!(await InterviewProfile.exists({ _id: req.params.id }))) {
      return res.status(404).json({ error: PROFILE_NOT_FOUND });
    }
    return res.json(await PracticeSet.find({ profileId: req.params.id }).sort(NEWEST_FIRST));
  }

  async function listReviews(req, res) {
    const filter = parseRubricFilter(req.query);
    if (filter.error) return res.status(400).json({ error: filter.error });
    if (!(await InterviewProfile.exists({ _id: req.params.id }))) {
      return res.status(404).json({ error: PROFILE_NOT_FOUND });
    }
    const query = { profileId: req.params.id, ...(filter.value && { rubric: filter.value }) };
    return res.json(await AnswerReview.find(query).sort(NEWEST_FIRST));
  }

  return { createProfile, listProfiles, getProfile, listPracticeSets, listReviews };
}
