import { after, before, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import PracticeSet from "../models/PracticeSet.js";
import { INTERVIEWER_SYSTEM_PROMPT } from "../prompts/interviewer.prompt.js";
import {
  MISSING_ID,
  buildClient,
  clearDatabase,
  createProfile,
  documentCounts,
  fakeLlm,
  sampleQuestions,
  startDatabase,
} from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

// A clock that advances 2.1 s per reading, so "model 2.1s" in the log is deterministic.
function steppingClock(stepMs = 2100) {
  let t = 0;
  return () => (t += stepMs);
}

describe("POST /api/practice/generate", () => {
  test("the brief's Frontend profile, 5 questions: 201 with the saved set", async () => {
    const profile = await createProfile();
    const { http, llm, logger } = buildClient({ now: steppingClock() });

    const res = await http.post("/api/practice/generate").send({ profileId: profile.id, questionCount: 5 });

    assert.equal(res.status, 201);
    assert.match(res.body._id, /^[a-f\d]{24}$/);
    assert.equal(res.body.profileId, profile.id);
    assert.equal(res.body.interviewType, "conceptual");
    assert.equal(res.body.questionCount, 5);
    assert.equal(res.body.questionsText, sampleQuestions(5));
    assert.equal(res.body.questions.length, 5);
    assert.deepEqual(res.body.questions[0], {
      number: 1,
      text: "Explain practice concept number 1 in an interview.",
      topic: "JavaScript",
    });
    assert.ok(res.body.createdAt);
    assert.equal(llm.calls.length, 1);
    assert.equal(llm.calls[0].system, INTERVIEWER_SYSTEM_PROMPT);

    const saved = await PracticeSet.findById(res.body._id);
    assert.equal(saved.questionsText, sampleQuestions(5));
    assert.ok(logger.lines.includes(`[practice] generate ${profile.id} → 5 conceptual questions · model 2.1s · PracticeSet ${res.body._id} created`));
    assert.ok(logger.lines.includes("[db] PracticeSet count: 1"));
  });

  test("the prompt is built from the saved profile, not from the request body", async () => {
    const profile = await createProfile({ experienceLevel: "Beginner", topics: ["HTML", "CSS"] });
    const { http, llm } = buildClient();

    await http.post("/api/practice/generate").send({
      profileId: profile.id,
      questionCount: 2,
      role: "Hacker",
      experienceLevel: "Advanced",
      topics: ["Anything"],
    });

    const { user } = llm.calls[0];
    assert.match(user, /Experience level: Beginner/);
    assert.match(user, /"topics": \[\s*"HTML",\s*"CSS"\s*\]/);
    assert.doesNotMatch(user, /Hacker|Anything|Advanced/);
  });

  test("interviewType coding is saved and changes the prompt", async () => {
    const profile = await createProfile();
    const { http, llm } = buildClient();
    const res = await http.post("/api/practice/generate").send({ profileId: profile.id, questionCount: 1, interviewType: "coding" });
    assert.equal(res.status, 201);
    assert.equal(res.body.interviewType, "coding");
    assert.match(llm.calls[0].user, /Interview type: Coding/);
    assert.match(llm.calls[0].user, /Write a function that/);
  });

  test("counts 1 and 10 are accepted", async () => {
    const profile = await createProfile();
    const { http } = buildClient();
    for (const questionCount of [1, 10]) {
      const res = await http.post("/api/practice/generate").send({ profileId: profile.id, questionCount });
      assert.equal(res.status, 201);
      assert.equal(res.body.questions.length, questionCount);
    }
  });

  for (const [label, patch, pattern] of [
    ["questionCount 0", { questionCount: 0 }, /questionCount must be a whole number from 1 to 10/],
    ["questionCount 11", { questionCount: 11 }, /questionCount/],
    ["questionCount 2.5", { questionCount: 2.5 }, /questionCount/],
    ['questionCount "5"', { questionCount: "5" }, /questionCount/],
    ["questionCount missing", { questionCount: undefined }, /questionCount/],
    ["questionCount null", { questionCount: null }, /questionCount/],
    ["questionCount -1", { questionCount: -1 }, /questionCount/],
    ["interviewType essay", { interviewType: "essay" }, /interviewType must be one of conceptual, coding/],
    ["profileId missing", { profileId: undefined }, /profileId must be a valid MongoDB ObjectId/],
    ["profileId malformed", { profileId: "not-an-id" }, /profileId/],
    ["profileId 12 characters", { profileId: "abcdefghijkl" }, /profileId/],
    ["profileId number", { profileId: 42 }, /profileId/],
  ]) {
    test(`400 before any model call: ${label}`, async () => {
      const profile = await createProfile();
      const { http, llm, logger } = buildClient();
      const res = await http.post("/api/practice/generate").send({ profileId: profile.id, questionCount: 5, ...patch });
      assert.equal(res.status, 400);
      assert.match(res.body.error, pattern);
      assert.equal(llm.calls.length, 0);
      assert.equal(await PracticeSet.countDocuments(), 0);
      assert.ok(logger.lines.some((line) => line.startsWith("[practice] generate → 400") && line.endsWith("(no model call)")));
    });
  }

  test("400 for a non-object body", async () => {
    const { http, llm } = buildClient();
    const res = await http.post("/api/practice/generate").set("Content-Type", "application/json").send("[1]");
    assert.equal(res.status, 400);
    assert.equal(llm.calls.length, 0);
  });

  test("missing profile: 404 and no model call", async () => {
    const { http, llm, logger } = buildClient();
    const res = await http.post("/api/practice/generate").send({ profileId: MISSING_ID, questionCount: 5 });
    assert.equal(res.status, 404);
    assert.equal(res.body.error, "Interview profile not found.");
    assert.equal(llm.calls.length, 0);
    assert.ok(logger.lines.includes(`[practice] generate ${MISSING_ID} → 404 profile not found (no model call)`));
  });

  for (const [label, answer, logPart] of [
    ["provider error", new Error("503 from provider with secret details"), "failed (Error) · nothing saved"],
    ["empty answer", "", "unparseable questions (empty answer)"],
    ["whitespace answer", "  \n ", "unparseable questions (empty answer)"],
    ["fewer questions than asked", sampleQuestions(3), "unparseable questions (expected 5, got 3)"],
    ["more questions than asked", sampleQuestions(6), "unparseable questions (expected 5, got 6)"],
    ["prose instead of questions", "I am unable to create questions for this role.", "expected 5, got 0"],
  ]) {
    test(`502 and nothing saved: ${label}`, async () => {
      const profile = await createProfile();
      const { http, llm, logger } = buildClient({ llm: fakeLlm(answer) });
      const before = await documentCounts();

      const res = await http.post("/api/practice/generate").send({ profileId: profile.id, questionCount: 5 });

      assert.equal(res.status, 502);
      assert.deepEqual(res.body, { error: "The questions could not be generated. Nothing was saved." });
      assert.equal(llm.calls.length, 1);
      assert.deepEqual(await documentCounts(), before);
      assert.equal(before.sets, 0);
      assert.ok(logger.lines.some((line) => line.includes("→ 502") && line.includes(logPart) && line.includes("nothing saved")), logger.lines.join("\n"));
      assert.doesNotMatch(JSON.stringify(res.body), /secret|503/);
    });
  }

  test("database error while saving → 500, generic message", async (t) => {
    const profile = await createProfile();
    const { http } = buildClient();
    t.mock.method(PracticeSet, "create", async () => {
      throw Object.assign(new Error("connection reset"), { name: "MongoNetworkError" });
    });
    const res = await http.post("/api/practice/generate").send({ profileId: profile.id, questionCount: 2 });
    mock.restoreAll();
    assert.equal(res.status, 500);
    assert.equal(res.body.error, "A database error occurred. Nothing was changed.");
    assert.equal(await PracticeSet.countDocuments(), 0);
  });
});
