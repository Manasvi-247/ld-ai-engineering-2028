import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import { RUBRIC_NOT_FOUND } from "./rubrics.js";
import { parseStatusFilter, parseSubmissionBody } from "../services/validation.js";
import { reviewStateBySubmission, withReviewState } from "../services/reviewState.service.js";

export const SUBMISSION_NOT_FOUND = "Submission not found.";

// The list leaves out the summary and code (the detail page loads them) but says whether
// code was supplied, so the table can mark summary-only submissions.
function listItem(submission) {
  const { summary, codeExcerpt, ...rest } = submission;
  return { ...rest, summaryLength: summary.length, codeLength: codeExcerpt.length };
}

export function createSubmissionsController({ logger }) {
  async function create(req, res) {
    const parsed = parseSubmissionBody(req.body);
    if (parsed.error) {
      logger.info("submission", `create → 400 ${parsed.error}`);
      return res.status(400).json({ error: parsed.error });
    }
    const rubric = await Rubric.findById(parsed.value.rubric, { title: 1 }).lean();
    if (!rubric) {
      logger.info("submission", `create → 404 rubric ${parsed.value.rubric} not found`);
      return res.status(404).json({ error: RUBRIC_NOT_FOUND });
    }
    const submission = await Submission.create(parsed.value);
    logger.info(
      "submission",
      `create → 201 sub=${submission.id} (rubric "${rubric.title}", summary ${submission.summary.length} chars, code ${submission.codeExcerpt.length} chars)`,
    );
    const saved = await Submission.findById(submission._id).populate("rubric").lean();
    return res.status(201).json(withReviewState(saved, new Map()));
  }

  async function list(req, res) {
    const filter = parseStatusFilter(req.query);
    if (filter.error) return res.status(400).json({ error: filter.error });
    const submissions = await Submission.find(filter.value ? { status: filter.value } : {})
      .sort({ createdAt: -1, _id: -1 })
      .populate("rubric", { title: 1 })
      .lean();
    const states = await reviewStateBySubmission(submissions.map((s) => s._id));
    res.json(submissions.map((s) => listItem(withReviewState(s, states))));
  }

  async function get(req, res) {
    const submission = await Submission.findById(req.params.id).populate("rubric").lean();
    if (!submission) return res.status(404).json({ error: SUBMISSION_NOT_FOUND });
    const states = await reviewStateBySubmission([submission._id]);
    return res.json(withReviewState(submission, states));
  }

  return { create, list, get };
}
