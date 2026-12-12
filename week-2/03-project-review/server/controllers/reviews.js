import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";
import { SUBMISSION_NOT_FOUND } from "./submissions.js";
import { parseApproveBody } from "../services/validation.js";
import { MAX_DRAFTS_PER_SUBMISSION } from "../services/limits.js";
import { criteriaCount } from "../services/logger.js";

export const REVIEW_FAILED = "The model couldn't produce a valid review. Nothing was saved.";
export const RUBRIC_GONE = "The rubric for this submission no longer exists.";
export const DRAFT_LIMIT = `This submission already has ${MAX_DRAFTS_PER_SUBMISSION} drafts (the draft limit). Approve or compare the existing drafts instead.`;
export const DRAFT_RACE = "Another draft was created for this submission at the same time. Refresh and try again.";
export const REVIEW_NOT_FOUND = "Review not found.";
export const ALREADY_APPROVED = "This review is already approved.";
export const OTHER_APPROVED = "Another review of this submission is already approved. Only one review can be released.";

const isDuplicateKey = (error) => error?.code === 11000;

function list(items) {
  return `[${items.join(", ")}]`;
}

// Order in generate is fixed: validate id → load submission and rubric from MongoDB (404) →
// draft limit (409) → model with checks (502, nothing saved) → one insert. The client's copy
// of the rubric or submission is never read.
export function createReviewsController({ reviewer, modelName, logger }) {
  async function generate(req, res) {
    const sub = req.params.id;
    const submission = await Submission.findById(sub).lean();
    if (!submission) {
      logger.info("review", `sub=${sub} → 404 submission not found (no model call)`);
      return res.status(404).json({ error: SUBMISSION_NOT_FOUND });
    }
    const rubric = await Rubric.findById(submission.rubric).lean();
    if (!rubric) {
      logger.info("review", `sub=${sub} → 404 rubric missing (no model call)`);
      return res.status(404).json({ error: RUBRIC_GONE });
    }

    const [draftCount, latest] = await Promise.all([
      Review.countDocuments({ submission: submission._id, status: "draft" }),
      Review.findOne({ submission: submission._id }, { attempt: 1 }).sort({ attempt: -1 }).lean(),
    ]);
    if (draftCount >= MAX_DRAFTS_PER_SUBMISSION) {
      logger.info("review", `sub=${sub} → 409 draft limit (${draftCount} drafts, no model call)`);
      return res.status(409).json({ error: DRAFT_LIMIT });
    }
    const attempt = (latest?.attempt ?? 0) + 1;

    logger.info(
      "review",
      `sub=${sub} → generating (rubric "${rubric.title}", ${criteriaCount(rubric.criteria.length)}, summary ${submission.summary.length} chars, code ${submission.codeExcerpt.length} chars)`,
    );
    const outcome = await reviewer.generateReview({ rubric, submission, attempt });
    if (!outcome.ok) {
      const detail =
        outcome.kind === "provider" ? `model failed (${outcome.errorName})` : `invalid output after retry (${outcome.reason})`;
      logger.error("review", `sub=${sub} → 502 ${detail} · nothing saved`);
      return res.status(502).json({ error: REVIEW_FAILED });
    }

    let review;
    try {
      review = await Review.create({
        submission: submission._id,
        rubric: rubric._id,
        attempt,
        structured: outcome.structured,
        draftFeedback: outcome.draftFeedback,
        flags: outcome.flags,
        usage: outcome.usage,
        model: modelName,
      });
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      logger.info("review", `sub=${sub} → 409 attempt ${attempt} already exists · nothing saved`);
      return res.status(409).json({ error: DRAFT_RACE });
    }

    const { droppedQuotes, forcedInsufficient } = outcome.flags;
    const kept = outcome.structured.criteria.reduce((n, c) => n + c.evidenceSeen.length, 0);
    logger.info(
      "review",
      `sub=${sub} → draft #${attempt} saved · quotes kept ${kept}/dropped ${droppedQuotes} · forced insufficient: ${list(forcedInsufficient)} · model ${outcome.took}`,
    );
    logger.info("db", `Review count: ${await Review.countDocuments()} · submission still ${submission.status}`);
    return res.status(201).json(review);
  }

  async function listForSubmission(req, res) {
    const exists = await Submission.exists({ _id: req.params.id });
    if (!exists) return res.status(404).json({ error: SUBMISSION_NOT_FOUND });
    const reviews = await Review.find({ submission: req.params.id }).sort({ attempt: 1 }).lean();
    return res.json(reviews);
  }

  // The status filter makes approval a single atomic step: of two identical requests racing
  // each other, only one finds the review still in "draft". The partial unique index on
  // approved reviews does the same for two different drafts of one submission.
  async function approve(req, res) {
    const rev = req.params.id;
    const parsed = parseApproveBody(req.body);
    if (parsed.error) {
      logger.info("review", `approve rev=${rev} → 400 ${parsed.error}`);
      return res.status(400).json({ error: parsed.error });
    }

    const review = await Review.findById(rev, { submission: 1, status: 1 }).lean();
    if (!review) {
      logger.info("review", `approve rev=${rev} → 404 review not found`);
      return res.status(404).json({ error: REVIEW_NOT_FOUND });
    }
    if (review.status === "approved") {
      logger.info("review", `approve rev=${rev} → 409 already approved`);
      return res.status(409).json({ error: ALREADY_APPROVED });
    }
    if (await Review.exists({ submission: review.submission, status: "approved" })) {
      logger.info("review", `approve rev=${rev} → 409 another review of this submission is approved`);
      return res.status(409).json({ error: OTHER_APPROVED });
    }

    let approved;
    try {
      approved = await Review.findOneAndUpdate(
        { _id: rev, status: "draft" },
        { $set: { status: "approved", finalFeedback: parsed.value, approvedAt: new Date() } },
        { new: true, runValidators: true },
      );
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      logger.info("review", `approve rev=${rev} → 409 another review of this submission is approved`);
      return res.status(409).json({ error: OTHER_APPROVED });
    }
    if (!approved) {
      logger.info("review", `approve rev=${rev} → 409 already approved`);
      return res.status(409).json({ error: ALREADY_APPROVED });
    }

    await Submission.updateOne({ _id: approved.submission }, { $set: { status: "reviewed" } });
    logger.info("review", `approve rev=${rev} → 200 approved · submission ${approved.submission} reviewed`);
    return res.json(approved);
  }

  return { generate, listForSubmission, approve };
}
