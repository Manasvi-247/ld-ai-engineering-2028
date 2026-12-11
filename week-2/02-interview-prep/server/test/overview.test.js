import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import AnswerReview from "../models/AnswerReview.js";
import { buildClient, clearDatabase, createProfile, startDatabase } from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

function review(profileId, verdict, createdAt) {
  return AnswerReview.create({
    profileId,
    question: "Explain closures",
    answer: "An answer",
    feedback: `Verdict: ${verdict}\nOne improvement: Practise.`,
    sections: { verdict, improvement: "Practise." },
    createdAt,
  });
}

test("empty database: zero counts, every verdict at 0, no recent reviews", async () => {
  const res = await buildClient().http.get("/api/overview");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    profiles: 0,
    practiceSets: 0,
    reviews: 0,
    verdicts: { Correct: 0, "Partially correct": 0, Incorrect: 0 },
    recentReviews: [],
  });
});

test("counts, verdict mix and the 5 newest reviews with their profile's role", async () => {
  const frontend = await createProfile();
  const backend = await createProfile({ role: "Backend Developer", experienceLevel: "Advanced" });
  const { http } = buildClient();
  await http.post("/api/practice/generate").send({ profileId: frontend.id, questionCount: 2 });

  const verdicts = ["Correct", "Correct", "Incorrect", "Partially correct", "Correct", "Incorrect"];
  const saved = [];
  for (const [i, verdict] of verdicts.entries()) {
    const owner = i % 2 ? backend : frontend;
    saved.push(await review(owner._id, verdict, new Date(Date.UTC(2026, 11, 1 + i))));
  }

  const res = await http.get("/api/overview");

  assert.equal(res.status, 200);
  assert.equal(res.body.profiles, 2);
  assert.equal(res.body.practiceSets, 1);
  assert.equal(res.body.reviews, 6);
  assert.deepEqual(res.body.verdicts, { Correct: 3, "Partially correct": 1, Incorrect: 2 });
  assert.equal(res.body.recentReviews.length, 5);
  assert.deepEqual(
    res.body.recentReviews.map((r) => r._id),
    saved.slice(1).reverse().map((r) => r.id),
  );
  const [newest] = res.body.recentReviews;
  assert.equal(newest.sections.verdict, "Incorrect");
  assert.deepEqual(newest.profile, { _id: backend.id, role: "Backend Developer", experienceLevel: "Advanced" });
  assert.equal(res.body.recentReviews[1].profile.role, "Frontend Developer");
});
