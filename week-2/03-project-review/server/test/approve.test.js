import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";
import { ALREADY_APPROVED, OTHER_APPROVED } from "../controllers/reviews.js";
import { MISSING_ID, buildClient, clearDatabase, generateDraft, setupSubmission, startDatabase } from "./helpers.js";

let stopDatabase;
before(async () => {
  stopDatabase = await startDatabase();
});
after(async () => stopDatabase());
beforeEach(clearDatabase);

const FINAL = "Edited by the instructor: good validation on create; add an id check before findById.";

async function draftFor(http, submission) {
  return (await generateDraft(http, submission.id)).body;
}

function approve(http, reviewId, finalFeedback = FINAL) {
  return http.patch(`/api/reviews/${reviewId}/approve`).send({ finalFeedback });
}

describe("PATCH /api/reviews/:id/approve", () => {
  test("200: final text saved separately, draft untouched, submission reviewed", async () => {
    const { submission } = await setupSubmission();
    const { http, logger } = buildClient();
    const draft = await draftFor(http, submission);

    const res = await approve(http, draft._id, `  ${FINAL}  `);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, "approved");
    assert.equal(res.body.finalFeedback, FINAL);
    assert.ok(Date.parse(res.body.approvedAt));
    assert.equal(res.body.draftFeedback, draft.draftFeedback);
    assert.deepEqual(res.body.structured, draft.structured);
    assert.notEqual(res.body.finalFeedback, res.body.draftFeedback);
    assert.equal((await Submission.findById(submission.id)).status, "reviewed");
    assert.ok(logger.lines.includes(`[review] approve rev=${draft._id} → 200 approved · submission ${submission.id} reviewed`));
  });

  test("approving twice → 409, the first approval is kept", async () => {
    const { submission } = await setupSubmission();
    const { http, logger } = buildClient();
    const draft = await draftFor(http, submission);
    await approve(http, draft._id);

    const res = await approve(http, draft._id, "A different final text that should never be saved.");

    assert.equal(res.status, 409);
    assert.equal(res.body.error, ALREADY_APPROVED);
    assert.equal((await Review.findById(draft._id)).finalFeedback, FINAL);
    assert.ok(logger.lines.includes(`[review] approve rev=${draft._id} → 409 already approved`));
  });

  test("approving a second draft when one is already approved → 409", async () => {
    const { submission } = await setupSubmission();
    const { http } = buildClient();
    const first = await draftFor(http, submission);
    const second = await draftFor(http, submission);
    await approve(http, first._id);

    const res = await approve(http, second._id);

    assert.equal(res.status, 409);
    assert.equal(res.body.error, OTHER_APPROVED);
    assert.equal((await Review.findById(second._id)).status, "draft");
  });

  test("concurrent double-click on the same draft → exactly one 200 and one 409", async () => {
    const { submission } = await setupSubmission();
    const { http } = buildClient();
    const draft = await draftFor(http, submission);

    const results = await Promise.all([approve(http, draft._id, `${FINAL} (A)`), approve(http, draft._id, `${FINAL} (B)`)]);

    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const winner = results.find((r) => r.status === 200).body.finalFeedback;
    assert.equal((await Review.findById(draft._id)).finalFeedback, winner);
    assert.equal(await Review.countDocuments({ status: "approved" }), 1);
  });

  test("concurrent approvals of two different drafts → one 200, one 409", async () => {
    const { submission } = await setupSubmission();
    const { http } = buildClient();
    const a = await draftFor(http, submission);
    const b = await draftFor(http, submission);

    const results = await Promise.all([approve(http, a._id), approve(http, b._id)]);

    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await Review.countDocuments({ submission: submission._id, status: "approved" }), 1);
  });

  test("a comparison draft after approval never touches the approved review", async () => {
    const { submission } = await setupSubmission();
    const { http, llm } = buildClient();
    const first = await draftFor(http, submission);
    const approved = (await approve(http, first._id)).body;

    const comparison = await generateDraft(http, submission.id);

    assert.equal(comparison.status, 201);
    assert.equal(comparison.body.attempt, 2);
    assert.equal(comparison.body.status, "draft");
    assert.ok(!llm.calls[1].user.includes(FINAL), "the approved text is not sent to the model");
    const stored = await Review.findById(first._id).lean();
    assert.equal(stored.status, "approved");
    assert.equal(stored.finalFeedback, approved.finalFeedback);
    assert.equal(stored.updatedAt.toISOString(), approved.updatedAt);
    assert.equal((await Submission.findById(submission.id)).status, "reviewed");
  });

  for (const [label, body, pattern] of [
    ["missing finalFeedback", {}, /finalFeedback must be a string/],
    ["blank finalFeedback", { finalFeedback: "    " }, /finalFeedback must not be blank/],
    ["too short", { finalFeedback: "Looks good." }, /at least 20/],
    ["too long", { finalFeedback: "f".repeat(6001) }, /at most 6,000/],
    ["not a string", { finalFeedback: ["Edited feedback that is long enough"] }, /must be a string/],
  ]) {
    test(`400: ${label}; the draft stays a draft`, async () => {
      const { submission } = await setupSubmission();
      const { http } = buildClient();
      const draft = await draftFor(http, submission);
      const res = await http.patch(`/api/reviews/${draft._id}/approve`).send(body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, pattern);
      assert.equal((await Review.findById(draft._id)).status, "draft");
      assert.equal((await Submission.findById(submission.id)).status, "pending");
    });
  }

  test("400 malformed id, 404 missing review", async () => {
    const { http, logger } = buildClient();
    assert.equal((await approve(http, "nope")).status, 400);
    const missing = await approve(http, MISSING_ID);
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error, "Review not found.");
    assert.ok(logger.lines.includes(`[review] approve rev=${MISSING_ID} → 404 review not found`));
  });
});

describe("GET /api/submissions/:id/reviews", () => {
  test("drafts and the approved review, in attempt order; they persist across requests", async () => {
    const { submission } = await setupSubmission();
    const { http } = buildClient();
    const first = await draftFor(http, submission);
    await draftFor(http, submission);
    await approve(http, first._id);

    const fresh = buildClient().http;
    const res = await fresh.get(`/api/submissions/${submission.id}/reviews`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.map((r) => [r.attempt, r.status]), [
      [1, "approved"],
      [2, "draft"],
    ]);
    assert.equal(res.body[0].finalFeedback, FINAL);
    assert.equal(res.body[1].finalFeedback, null);
    const detail = await fresh.get(`/api/submissions/${submission.id}`);
    assert.equal(detail.body.reviewStatus, "approved");
    assert.equal(detail.body.status, "reviewed");
  });

  test("empty list for a submission with no reviews; 404 missing; 400 malformed", async () => {
    const { submission } = await setupSubmission();
    const { http } = buildClient();
    assert.deepEqual((await http.get(`/api/submissions/${submission.id}/reviews`)).body, []);
    assert.equal((await http.get(`/api/submissions/${MISSING_ID}/reviews`)).status, 404);
    assert.equal((await http.get("/api/submissions/zzz/reviews")).status, 400);
  });
});
