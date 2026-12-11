import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";
import {
  MISSING_ID,
  SAMPLE_FEEDBACK,
  buildClient,
  clearDatabase,
  createProfile,
  frontendProfile,
  sampleQuestions,
  startDatabase,
} from "./helpers.js";
import { parseFeedback } from "../services/parsers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

function addSet(profileId, createdAt) {
  return PracticeSet.create({
    profileId,
    questionCount: 1,
    questionsText: sampleQuestions(1),
    questions: [{ number: 1, text: "Explain closures.", topic: "JavaScript" }],
    createdAt,
  });
}

function addReview(profileId, { createdAt, rubric = "conceptual" } = {}) {
  return AnswerReview.create({
    profileId,
    question: "Explain closures",
    answer: "An answer",
    rubric,
    feedback: SAMPLE_FEEDBACK,
    sections: parseFeedback(SAMPLE_FEEDBACK).sections,
    createdAt,
  });
}

describe("POST /api/profiles", () => {
  test("201 with the saved profile; topics trimmed and de-duplicated case-insensitively", async () => {
    const { http, logger } = buildClient();
    const res = await http
      .post("/api/profiles")
      .send(frontendProfile({ role: "  Frontend Developer ", topics: ["JavaScript", " react ", "React", "javascript", "Browser APIs"] }));

    assert.equal(res.status, 201);
    assert.match(res.body._id, /^[a-f\d]{24}$/);
    assert.equal(res.body.role, "Frontend Developer");
    assert.equal(res.body.experienceLevel, "Intermediate");
    assert.deepEqual(res.body.topics, ["JavaScript", "react", "Browser APIs"]);
    assert.ok(res.body.createdAt);
    assert.equal(await InterviewProfile.countDocuments(), 1);
    assert.ok(logger.lines.includes(`[profiles] created ${res.body._id} Frontend Developer · Intermediate`));
  });

  test("extra fields in the body are ignored", async () => {
    const { http } = buildClient();
    const res = await http.post("/api/profiles").send({ ...frontendProfile(), _id: MISSING_ID, setCount: 99 });
    assert.equal(res.status, 201);
    assert.notEqual(res.body._id, MISSING_ID);
    assert.equal(res.body.setCount, undefined);
  });

  for (const [label, body, pattern] of [
    ["missing role", { experienceLevel: "Beginner", topics: ["HTML"] }, /role must be a string/],
    ["blank role", frontendProfile({ role: "   " }), /role must not be blank/],
    ["one-character role", frontendProfile({ role: "A" }), /at least 2/],
    ["81-character role", frontendProfile({ role: "R".repeat(81) }), /at most 80/],
    ["numeric role", frontendProfile({ role: 42 }), /role must be a string/],
    ["bad level", frontendProfile({ experienceLevel: "Expert" }), /experienceLevel must be one of Beginner, Intermediate, Advanced/],
    ["lowercase level", frontendProfile({ experienceLevel: "beginner" }), /experienceLevel/],
    ["missing level", { role: "Dev", topics: ["HTML"] }, /experienceLevel/],
    ["empty topics", frontendProfile({ topics: [] }), /at least one topic/],
    ["topics not an array", frontendProfile({ topics: "React" }), /topics must be an array/],
    ["missing topics", { role: "Dev", experienceLevel: "Beginner" }, /topics must be an array/],
    ["blank topic", frontendProfile({ topics: ["React", "  "] }), /non-empty string/],
    ["non-string topic", frontendProfile({ topics: ["React", 7] }), /non-empty string/],
    ["41-character topic", frontendProfile({ topics: ["T".repeat(41)] }), /at most 40/],
    ["too many topics", frontendProfile({ topics: ["a", "b", "c", "d", "e", "f", "g", "h", "i"] }), /at most 8 topics/],
    ["array body", [frontendProfile()], /JSON body/],
  ]) {
    test(`400: ${label}`, async () => {
      const { http } = buildClient();
      const res = await http.post("/api/profiles").send(body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, pattern);
      assert.equal(await InterviewProfile.countDocuments(), 0);
    });
  }

  test("8 topics after de-duplication are accepted", async () => {
    const { http } = buildClient();
    const topics = ["a", "b", "c", "d", "e", "f", "g", "h", "A", "B"];
    const res = await http.post("/api/profiles").send(frontendProfile({ topics }));
    assert.equal(res.status, 201);
    assert.equal(res.body.topics.length, 8);
  });

  test("malformed JSON: 400 with a short message", async () => {
    const { http } = buildClient();
    const res = await http.post("/api/profiles").set("Content-Type", "application/json").send("{bad");
    assert.equal(res.status, 400);
    assert.equal(res.body.error, "The request body must be valid JSON.");
  });
});

describe("GET /api/profiles", () => {
  test("empty list", async () => {
    const res = await buildClient().http.get("/api/profiles");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
  });

  test("each profile carries setCount, reviewCount and lastActivityAt; newest activity first", async () => {
    const older = await createProfile({ role: "Backend Developer", createdAt: new Date("2026-12-01T10:00:00Z") });
    const newer = await createProfile({ role: "Frontend Developer", createdAt: new Date("2026-12-05T10:00:00Z") });
    const idle = await createProfile({ role: "Data Engineer", createdAt: new Date("2026-12-03T10:00:00Z") });
    await addSet(older._id, new Date("2026-12-06T10:00:00Z"));
    await addSet(older._id, new Date("2026-12-07T10:00:00Z"));
    await addReview(older._id, { createdAt: new Date("2026-12-09T10:00:00Z") });
    await addSet(newer._id, new Date("2026-12-08T10:00:00Z"));

    const res = await buildClient().http.get("/api/profiles");

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.map((p) => [p.role, p.setCount, p.reviewCount, p.lastActivityAt]),
      [
        ["Backend Developer", 2, 1, "2026-12-09T10:00:00.000Z"],
        ["Frontend Developer", 1, 0, "2026-12-08T10:00:00.000Z"],
        ["Data Engineer", 0, 0, "2026-12-03T10:00:00.000Z"],
      ],
    );
    assert.equal(res.body[2]._id, idle.id);
    assert.deepEqual(res.body[0].topics, ["JavaScript", "React", "Browser APIs"]);
  });
});

describe("GET /api/profiles/:id", () => {
  test("200 with counts", async () => {
    const profile = await createProfile();
    await addReview(profile._id);
    const res = await buildClient().http.get(`/api/profiles/${profile.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body._id, profile.id);
    assert.equal(res.body.setCount, 0);
    assert.equal(res.body.reviewCount, 1);
    assert.ok(res.body.lastActivityAt);
  });

  test("400 malformed id, 404 unknown id", async () => {
    const { http } = buildClient();
    for (const bad of ["not-an-id", "abcdefghijkl"]) {
      const res = await http.get(`/api/profiles/${bad}`);
      assert.equal(res.status, 400);
      assert.match(res.body.error, /valid MongoDB ObjectId/);
    }
    const res = await http.get(`/api/profiles/${MISSING_ID}`);
    assert.equal(res.status, 404);
    assert.equal(res.body.error, "Interview profile not found.");
  });
});

describe("GET /api/profiles/:id/practice-sets and /reviews", () => {
  test("practice sets: only this profile's, newest first", async () => {
    const profile = await createProfile();
    const other = await createProfile({ role: "Other role" });
    const first = await addSet(profile._id, new Date("2026-12-01T10:00:00Z"));
    const second = await addSet(profile._id, new Date("2026-12-02T10:00:00Z"));
    await addSet(other._id);

    const res = await buildClient().http.get(`/api/profiles/${profile.id}/practice-sets`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((s) => s._id), [second.id, first.id]);
  });

  test("reviews: newest first, optional rubric filter", async () => {
    const profile = await createProfile();
    const a = await addReview(profile._id, { createdAt: new Date("2026-12-01T10:00:00Z"), rubric: "coding" });
    const b = await addReview(profile._id, { createdAt: new Date("2026-12-02T10:00:00Z") });
    await addReview((await createProfile({ role: "Other role" }))._id);
    const { http } = buildClient();

    assert.deepEqual((await http.get(`/api/profiles/${profile.id}/reviews`)).body.map((r) => r._id), [b.id, a.id]);
    assert.deepEqual((await http.get(`/api/profiles/${profile.id}/reviews?rubric=coding`)).body.map((r) => r._id), [a.id]);
    assert.deepEqual((await http.get(`/api/profiles/${profile.id}/reviews?rubric=conceptual`)).body.map((r) => r._id), [b.id]);
  });

  test("bad rubric filter → 400; unknown profile → 404; malformed id → 400", async () => {
    const profile = await createProfile();
    const { http } = buildClient();
    const bad = await http.get(`/api/profiles/${profile.id}/reviews?rubric=essay`);
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /rubric must be one of conceptual, coding/);
    assert.equal((await http.get(`/api/profiles/${profile.id}/reviews?rubric=a&rubric=b`)).status, 400);
    assert.equal((await http.get(`/api/profiles/${MISSING_ID}/reviews`)).status, 404);
    assert.equal((await http.get(`/api/profiles/${MISSING_ID}/practice-sets`)).status, 404);
    assert.equal((await http.get("/api/profiles/xyz/practice-sets")).status, 400);
  });
});

test("unknown route → 404 JSON", async () => {
  const res = await buildClient().http.get("/api/nope");
  assert.equal(res.status, 404);
  assert.equal(res.body.error, "Route not found.");
});
