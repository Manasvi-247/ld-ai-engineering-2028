import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";
import { INTERVIEWER_SYSTEM_PROMPT } from "../prompts/interviewer.prompt.js";

export const MODELS = [InterviewProfile, PracticeSet, AnswerReview];

export const SAMPLE_FEEDBACK = `Verdict: Partially correct
Correct points:
- Says a closure keeps access to variables from the outer function
- Gives a counter example
Missing concepts:
- Lexical scoping: the scope is fixed where the function is defined
Reasoning: The core idea is right but the answer does not explain why the variables stay alive.
One improvement: Explain that the inner function keeps a reference to its lexical environment, with a short example.`;

export function sampleQuestions(count, topics = ["JavaScript", "React", "Browser APIs"]) {
  return Array.from(
    { length: count },
    (_, i) => `${i + 1}. Explain practice concept number ${i + 1} in an interview. [${topics[i % topics.length]}]`,
  ).join("\n");
}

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
  const [profiles, sets, reviews] = await Promise.all(MODELS.map((Model) => Model.countDocuments()));
  return { profiles, sets, reviews };
}

// Stands in for Gemini and records every call, so tests can assert "no model call" and
// inspect the exact messages. By default it answers like a well-behaved model: N numbered
// questions for the interviewer, SAMPLE_FEEDBACK for the evaluator. `answer` overrides
// that with a string, a function of { system, user } or an Error to throw.
export function fakeLlm(answer) {
  const calls = [];
  return {
    calls,
    async invoke(messages, options) {
      const [system, user] = messages.map((m) => m.content);
      calls.push({ messages, options, system, user });
      if (answer instanceof Error) throw answer;
      if (typeof answer === "function") return { content: await answer({ system, user }) };
      if (answer !== undefined) return { content: answer };
      if (system === INTERVIEWER_SYSTEM_PROMPT) {
        return { content: sampleQuestions(Number(user.match(/Number of questions: (\d+)/)[1])) };
      }
      return { content: SAMPLE_FEEDBACK };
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

export function frontendProfile(overrides = {}) {
  return {
    role: "Frontend Developer",
    experienceLevel: "Intermediate",
    topics: ["JavaScript", "React", "Browser APIs"],
    ...overrides,
  };
}

export async function createProfile(overrides) {
  return InterviewProfile.create(frontendProfile(overrides));
}

export const MISSING_ID = "64f000000000000000000001";
