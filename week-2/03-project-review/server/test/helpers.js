import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";
import { EXPRESS_RUBRIC, REACT_RUBRIC, SEED_SUBMISSIONS } from "../scripts/seedData.js";

export const MODELS = [Rubric, Submission, Review];
export const MISSING_ID = "64f000000000000000000001";
export const USAGE = { input_tokens: 1200, output_tokens: 300, total_tokens: 1500, input_token_details: { cache_read: 1024 } };

// In-memory MongoDB, so the suite runs offline and never touches Atlas.
export async function startDatabase() {
  const server = await MongoMemoryServer.create();
  await mongoose.connect(server.getUri());
  await Promise.all(MODELS.map((Model) => Model.init()));
  return async () => {
    await mongoose.disconnect();
    await server.stop();
  };
}

export async function clearDatabase() {
  await Promise.all(MODELS.map((Model) => Model.deleteMany({})));
}

export async function documentCounts() {
  const [rubrics, submissions, reviews] = await Promise.all(MODELS.map((Model) => Model.countDocuments()));
  return { rubrics, submissions, reviews };
}

export function between(text, open, close) {
  const start = text.indexOf(open);
  const end = text.indexOf(close, start + open.length);
  return start === -1 || end === -1 ? null : text.slice(start + open.length, end);
}

// The criterion names the model is allowed to use, read back from the JSON schema that was
// sent with the call: the same thing Gemini would see.
export function schemaNames(responseSchema) {
  return responseSchema.properties.criteria.items.properties.criterion.enum;
}

// A well-formed review whose quotes are real text from the submission summary.
export function validReview(names, quote, overrides = {}) {
  return {
    summary: "The submission describes the main features and shows some of the required evidence.",
    criteria: names.map((criterion) => ({
      criterion,
      evidenceLevel: "partial",
      evidenceSeen: [{ quote, observation: `This text is relevant to ${criterion}.` }],
      missingEvidence: ["No example requests or responses are shown."],
      suggestions: [`Add a short example that demonstrates ${criterion}.`],
    })),
    ...overrides,
  };
}

function defaultAnswer({ user, options }) {
  const summary = between(user, "<submission_summary>\n", "\n</submission_summary>");
  const firstSentence = summary.split(". ")[0];
  return validReview(schemaNames(options.responseSchema), firstSentence);
}

function asReply(answer, { usage, truncated }) {
  const content = typeof answer === "string" ? answer : JSON.stringify(answer);
  return {
    content,
    usage_metadata: usage,
    response_metadata: truncated ? { finish_reason: "MAX_TOKENS", normalized_finish_reason: "length" } : { finish_reason: "STOP" },
  };
}

// Stands in for Gemini and records every call, so tests can assert "no model call" and
// inspect the exact messages and the response schema. By default it answers with a valid
// review quoting the submission. `answers` overrides that: one answer for every call, or an
// array used call by call. An answer is an object (sent as JSON), a string, an Error to
// throw, or a function of the call returning one of those.
export function fakeLlm(answers, { usage = USAGE, truncated = false } = {}) {
  const calls = [];
  return {
    calls,
    async invoke(messages, options) {
      const [system, user] = messages.map((m) => m.content);
      const call = { messages, options, system, user, index: calls.length };
      calls.push(call);
      let answer = Array.isArray(answers) ? answers[Math.min(call.index, answers.length - 1)] : answers;
      if (typeof answer === "function") answer = await answer(call);
      if (answer instanceof Error) throw answer;
      return asReply(answer ?? defaultAnswer(call), { usage, truncated });
    },
  };
}

export function captureLogger() {
  const lines = [];
  return {
    lines,
    info: (tag, message) => lines.push(`[${tag}] ${message}`),
    error: (tag, message) => lines.push(`[${tag}] ${message}`),
  };
}

export function buildClient({ llm = fakeLlm(), now } = {}) {
  const logger = captureLogger();
  const app = createApp({ llm, modelName: "fake-model", logger, now });
  return { http: request(app), llm, logger };
}

export function rubricBody(overrides = {}) {
  return { ...structuredClone(EXPRESS_RUBRIC), ...overrides };
}

export async function createRubric(overrides) {
  return Rubric.create(rubricBody(overrides));
}

export async function createReactRubric() {
  return Rubric.create(structuredClone(REACT_RUBRIC));
}

// The seeded submissions by project name, so tests use the same synthetic data as the demo.
export function seedSubmission(projectName) {
  const { rubricKey, ...fields } = SEED_SUBMISSIONS.find((s) => s.projectName === projectName);
  return fields;
}

export async function createSubmission(rubricId, overrides = {}) {
  return Submission.create({ ...seedSubmission("Task Tracker API"), rubric: rubricId, ...overrides });
}

export async function setupSubmission(overrides) {
  const rubric = await createRubric();
  const submission = await createSubmission(rubric._id, overrides);
  return { rubric, submission };
}

export async function generateDraft(http, submissionId) {
  return http.post(`/api/submissions/${submissionId}/reviews`).send({});
}
