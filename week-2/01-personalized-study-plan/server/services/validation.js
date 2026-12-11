import { randomUUID } from "node:crypto";

// Same limits as the StudyPlan schema, checked up front so bad input never reaches MongoDB.
export const MAX_PLAN_TEXT = 50_000;
export const MAX_TITLE = 120;

const OBJECT_ID = /^[a-f\d]{24}$/i;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// mongoose.isValidObjectId also accepts any 12-character string, so match the hex form.
export function isObjectId(value) {
  return typeof value === "string" && OBJECT_ID.test(value);
}

export function isGoalVersion(value) {
  return typeof value === "string" && ISO_TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value));
}

export function isPreviewId(value) {
  return typeof value === "string" && UUID.test(value);
}

export function newPreviewId() {
  return randomUUID();
}

function isBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

export function parsePreviewBody(body) {
  if (!isBody(body)) return { error: "Send a JSON body with goalId." };
  if (!isObjectId(body.goalId)) return { error: "goalId must be a valid MongoDB ObjectId." };
  return { value: { goalId: body.goalId } };
}

export function parseConfirmBody(body) {
  if (!isBody(body)) return { error: "Send a JSON body with goalId, goalVersion and generatedPlan." };
  const { goalId, goalVersion, generatedPlan, previewId, title } = body;

  if (!isObjectId(goalId)) return { error: "goalId must be a valid MongoDB ObjectId." };
  if (!isGoalVersion(goalVersion)) {
    return { error: "goalVersion must be the ISO timestamp returned by the preview." };
  }
  if (typeof generatedPlan !== "string" || !generatedPlan.trim()) {
    return { error: "generatedPlan must be a non-empty string." };
  }
  if (generatedPlan.length > MAX_PLAN_TEXT) {
    return { error: `generatedPlan must be at most ${MAX_PLAN_TEXT.toLocaleString("en-US")} characters.` };
  }
  if (previewId !== undefined && !isPreviewId(previewId)) {
    return { error: "previewId must be the id returned by the preview." };
  }
  if (title !== undefined && typeof title !== "string") return { error: "title must be a string." };
  if (typeof title === "string" && title.trim().length > MAX_TITLE) {
    return { error: `title must be at most ${MAX_TITLE} characters.` };
  }

  return {
    value: {
      goalId,
      goalVersion,
      generatedPlan: generatedPlan.trim(),
      previewId,
      title: title?.trim() || undefined,
    },
  };
}

// router.param handler: a malformed :id is a 400 before any database query.
export function requireObjectIdParam(req, res, next, id) {
  if (!isObjectId(id)) return res.status(400).json({ error: "The id in the URL must be a valid MongoDB ObjectId." });
  next();
}
