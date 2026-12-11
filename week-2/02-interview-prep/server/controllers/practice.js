import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";
import { PROFILE_NOT_FOUND } from "./profiles.js";
import { parseGenerateBody, parseReviewBody } from "../services/validation.js";
import { seconds } from "../services/logger.js";

const GENERATE_FAILED = "The questions could not be generated. Nothing was saved.";
const REVIEW_FAILED = "Feedback could not be generated. Nothing was saved.";
const SET_NOT_FOUND = "Practice set not found for this profile.";

// Order inside each handler is fixed: validate → load from MongoDB (400/404, no model call)
// → model (502 on error, empty or unparseable text, nothing saved) → one create.
export function createPracticeController({ interviewer, evaluator, modelName, logger, now = Date.now }) {
  async function callModel(area, profileId, run) {
    const started = now();
    try {
      const result = await run();
      return { ...result, took: seconds(now() - started) };
    } catch (error) {
      logger.error("practice", `${area} ${profileId} → 502 model ${modelName} failed (${error.name}) · nothing saved`);
      return { failed: true };
    }
  }

  async function generate(req, res) {
    const parsed = parseGenerateBody(req.body);
    if (parsed.error) {
      logger.info("practice", `generate → 400 ${parsed.error} (no model call)`);
      return res.status(400).json({ error: parsed.error });
    }
    const { profileId, questionCount, interviewType } = parsed.value;

    const profile = await InterviewProfile.findById(profileId);
    if (!profile) {
      logger.info("practice", `generate ${profileId} → 404 profile not found (no model call)`);
      return res.status(404).json({ error: PROFILE_NOT_FOUND });
    }

    const outcome = await callModel("generate", profileId, () =>
      interviewer.generateQuestions({ profile, questionCount, interviewType }),
    );
    if (outcome.failed) return res.status(502).json({ error: GENERATE_FAILED });
    if (!outcome.parsed.ok) {
      logger.error("practice", `generate ${profileId} → 502 unparseable questions (${outcome.parsed.reason}) · model ${outcome.took} · nothing saved`);
      return res.status(502).json({ error: GENERATE_FAILED });
    }

    const set = await PracticeSet.create({
      profileId: profile._id,
      interviewType,
      questionCount,
      questionsText: outcome.text,
      questions: outcome.parsed.questions,
    });
    logger.info(
      "practice",
      `generate ${profileId} → ${questionCount} ${interviewType} ${questionCount === 1 ? "question" : "questions"} · model ${outcome.took} · PracticeSet ${set.id} created`,
    );
    logger.info("db", `PracticeSet count: ${await PracticeSet.countDocuments()}`);
    return res.status(201).json(set);
  }

  // When the answer is linked to a saved set, the question text comes from MongoDB, not
  // from the request, so the evaluator grades the question that was actually asked.
  async function resolveQuestion({ profileId, practiceSetId, questionNumber, question }) {
    if (!practiceSetId) return { question };
    const set = await PracticeSet.findOne({ _id: practiceSetId, profileId }, { questions: 1, questionCount: 1 });
    if (!set) return { status: 404, error: SET_NOT_FOUND };
    if (questionNumber === undefined) return { question };
    const stored = set.questions.find((q) => q.number === questionNumber);
    if (!stored) return { status: 400, error: `questionNumber ${questionNumber} is not in this practice set.` };
    return { question: stored.text };
  }

  async function review(req, res) {
    const parsed = parseReviewBody(req.body);
    if (parsed.error) {
      logger.info("practice", `review → 400 ${parsed.error} (no model call)`);
      return res.status(400).json({ error: parsed.error });
    }
    const { profileId, answer, rubric, practiceSetId, questionNumber } = parsed.value;

    const profile = await InterviewProfile.findById(profileId);
    if (!profile) {
      logger.info("practice", `review ${profileId} → 404 profile not found (no model call)`);
      return res.status(404).json({ error: PROFILE_NOT_FOUND });
    }
    const resolved = await resolveQuestion(parsed.value);
    if (resolved.error) {
      logger.info("practice", `review ${profileId} → ${resolved.status} ${resolved.error} (no model call)`);
      return res.status(resolved.status).json({ error: resolved.error });
    }
    const { question } = resolved;

    const outcome = await callModel("review", profileId, () =>
      evaluator.evaluateAnswer({ profile, question, answer, rubric }),
    );
    if (outcome.failed) return res.status(502).json({ error: REVIEW_FAILED });
    if (!outcome.parsed.ok) {
      logger.error("practice", `review ${profileId} → 502 unparseable feedback (${outcome.parsed.reason}) · model ${outcome.took} · nothing saved`);
      return res.status(502).json({ error: REVIEW_FAILED });
    }

    const saved = await AnswerReview.create({
      profileId: profile._id,
      practiceSetId,
      questionNumber,
      question,
      answer,
      rubric,
      feedback: outcome.text,
      sections: outcome.parsed.sections,
    });
    logger.info(
      "practice",
      `review ${profileId} → ${saved.sections.verdict} (${rubric}) · model ${outcome.took} · AnswerReview ${saved.id} created`,
    );
    logger.info("db", `AnswerReview count: ${await AnswerReview.countDocuments()}`);
    return res.status(201).json(saved);
  }

  return { generate, review };
}
