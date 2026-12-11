import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../app.js";
import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";

// Pinned clock for every HTTP test: 2026-12-11 10:00 UTC.
export const NOW = new Date("2026-12-11T10:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

export const SAMPLE_PLAN = "Day 1 · 2026-12-11 · 1.5 h\n  Hooks: useState (60 min)\n  Practice: counter (30 min)";

export function isoDay(offsetDays, from = NOW) {
  return new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()) + offsetDays * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

// In-memory MongoDB, so the suite runs offline and never touches Atlas.
export async function startDatabase() {
  const server = await MongoMemoryServer.create();
  await mongoose.connect(server.getUri());
  await Promise.all([StudyGoal.init(), StudyPlan.init()]);
  return async () => {
    await mongoose.disconnect();
    await server.stop();
  };
}

export async function clearDatabase() {
  await Promise.all([StudyGoal.deleteMany({}), StudyPlan.deleteMany({})]);
}

// Stands in for the Gemini planner and records every call, so tests can assert
// "no model invocation" as well as what context the model would have received.
export function fakePlanner(answer = SAMPLE_PLAN) {
  const calls = [];
  return {
    modelName: "fake-model",
    calls,
    async generateStudyPlan(context) {
      calls.push(context);
      return typeof answer === "function" ? answer(context) : answer;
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

export function buildClient({ planner = fakePlanner(), llm, now = () => NOW } = {}) {
  const logger = captureLogger();
  const app = createApp({ planner, llm, logger, now });
  return { http: request(app), planner, logger };
}

export function reactGoal(overrides = {}) {
  return {
    subject: "React",
    topics: ["Hooks", "Routing", "Redux"],
    deadline: isoDay(4),
    hoursPerDay: 1.5,
    proficiency: "Beginner",
    ...overrides,
  };
}

export async function createGoal(overrides) {
  return StudyGoal.create(reactGoal(overrides));
}

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
