import { EXPERIENCE_LEVELS, INTERVIEW_TYPES, RUBRIC_KEYS } from "../prompts/rubrics.js";

// Same limits as the Mongoose schemas, checked up front so a bad request is a clear 400
// and never reaches the model or the database.
export const LIMITS = {
  role: { min: 2, max: 80 },
  topic: { max: 40 },
  topics: { min: 1, max: 8 },
  questionCount: { min: 1, max: 10 },
  question: { min: 5, max: 1000 },
  answer: { min: 1, max: 5000 },
};

const OBJECT_ID = /^[a-f\d]{24}$/i;

// mongoose.isValidObjectId also accepts any 12-character string, so match the hex form.
export function isObjectId(value) {
  return typeof value === "string" && OBJECT_ID.test(value);
}

function isBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

function fail(error) {
  return { error };
}

function checkText(value, name, { min, max }) {
  if (typeof value !== "string") return { error: `${name} must be a string.` };
  const text = value.trim();
  if (!text) return { error: `${name} must not be blank.` };
  if (text.length < min) return { error: `${name} must be at least ${min} characters.` };
  if (text.length > max) return { error: `${name} must be at most ${max.toLocaleString("en-US")} characters.` };
  return { value: text };
}

// Trims each topic and drops case-insensitive repeats ("React", "react " → "React").
export function normaliseTopics(topics) {
  if (!Array.isArray(topics)) return fail("topics must be an array of strings.");
  const seen = new Set();
  const unique = [];
  for (const topic of topics) {
    if (typeof topic !== "string" || !topic.trim()) return fail("Each topic must be a non-empty string.");
    const text = topic.trim();
    if (text.length > LIMITS.topic.max) return fail(`Each topic must be at most ${LIMITS.topic.max} characters.`);
    const key = text.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(text);
    }
  }
  if (unique.length < LIMITS.topics.min) return fail("Add at least one topic.");
  if (unique.length > LIMITS.topics.max) return fail(`Add at most ${LIMITS.topics.max} topics.`);
  return { value: unique };
}

export function parseProfileBody(body) {
  if (!isBody(body)) return fail("Send a JSON body with role, experienceLevel and topics.");

  const role = checkText(body.role, "role", LIMITS.role);
  if (role.error) return role;
  if (!EXPERIENCE_LEVELS.includes(body.experienceLevel)) {
    return fail(`experienceLevel must be one of ${EXPERIENCE_LEVELS.join(", ")}.`);
  }
  const topics = normaliseTopics(body.topics);
  if (topics.error) return topics;

  return { value: { role: role.value, experienceLevel: body.experienceLevel, topics: topics.value } };
}

export function parseGenerateBody(body) {
  if (!isBody(body)) return fail("Send a JSON body with profileId and questionCount.");
  if (!isObjectId(body.profileId)) return fail("profileId must be a valid MongoDB ObjectId.");

  const { questionCount, interviewType = "conceptual" } = body;
  const { min, max } = LIMITS.questionCount;
  if (typeof questionCount !== "number" || !Number.isInteger(questionCount) || questionCount < min || questionCount > max) {
    return fail(`questionCount must be a whole number from ${min} to ${max}.`);
  }
  if (!INTERVIEW_TYPES.includes(interviewType)) return fail(`interviewType must be one of ${INTERVIEW_TYPES.join(", ")}.`);

  return { value: { profileId: body.profileId, questionCount, interviewType } };
}

export function parseReviewBody(body) {
  if (!isBody(body)) return fail("Send a JSON body with profileId, question and answer.");
  if (!isObjectId(body.profileId)) return fail("profileId must be a valid MongoDB ObjectId.");

  const question = checkText(body.question, "question", LIMITS.question);
  if (question.error) return question;
  const answer = checkText(body.answer, "answer", LIMITS.answer);
  if (answer.error) return answer;

  const { rubric = "conceptual", practiceSetId, questionNumber } = body;
  if (!RUBRIC_KEYS.includes(rubric)) return fail(`rubric must be one of ${RUBRIC_KEYS.join(", ")}.`);
  if (practiceSetId !== undefined && !isObjectId(practiceSetId)) {
    return fail("practiceSetId must be a valid MongoDB ObjectId.");
  }
  if (questionNumber !== undefined) {
    if (practiceSetId === undefined) return fail("questionNumber needs a practiceSetId.");
    if (!Number.isInteger(questionNumber) || questionNumber < 1 || questionNumber > LIMITS.questionCount.max) {
      return fail(`questionNumber must be a whole number from 1 to ${LIMITS.questionCount.max}.`);
    }
  }

  return {
    value: {
      profileId: body.profileId,
      question: question.value,
      answer: answer.value,
      rubric,
      practiceSetId,
      questionNumber,
    },
  };
}

export function parseRubricFilter(query) {
  const { rubric } = query ?? {};
  if (rubric === undefined || rubric === "") return { value: undefined };
  if (typeof rubric !== "string" || !RUBRIC_KEYS.includes(rubric)) {
    return fail(`rubric must be one of ${RUBRIC_KEYS.join(", ")}.`);
  }
  return { value: rubric };
}

// router.param handler: a malformed :id is a 400 before any database query.
export function requireObjectIdParam(req, res, next, id) {
  if (!isObjectId(id)) return res.status(400).json({ error: "The id in the URL must be a valid MongoDB ObjectId." });
  next();
}
