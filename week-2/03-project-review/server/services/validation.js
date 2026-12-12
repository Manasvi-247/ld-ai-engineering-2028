import { LIMITS, SUBMISSION_STATUSES } from "./limits.js";

// Same limits as the Mongoose schemas, checked up front so a bad request is a clear 400 and
// never reaches the model or the database.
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

function count(n) {
  return n.toLocaleString("en-US");
}

function checkText(value, name, { min = 0, max }) {
  if (typeof value !== "string") return fail(`${name} must be a string.`);
  const text = value.trim();
  if (!text && min > 0) return fail(`${name} must not be blank.`);
  if (text.length < min) return fail(`${name} must be at least ${count(min)} characters.`);
  if (text.length > max) return fail(`${name} must be at most ${count(max)} characters.`);
  return { value: text };
}

function optionalText(value, name, limits) {
  if (value === undefined || value === null) return { value: "" };
  return checkText(value, name, limits);
}

function parseCriteria(criteria) {
  const { min, max } = LIMITS.criteria;
  if (!Array.isArray(criteria)) return fail("criteria must be an array of { name, description }.");
  if (criteria.length < min) return fail(`Add at least ${min} criterion.`);
  if (criteria.length > max) return fail(`Add at most ${max} criteria.`);

  const seen = new Set();
  const value = [];
  for (const [index, item] of criteria.entries()) {
    if (!isBody(item)) return fail(`criteria[${index}] must be an object with name and description.`);
    const name = checkText(item.name, `criteria[${index}].name`, LIMITS.criterionName);
    if (name.error) return name;
    const description = checkText(item.description, `criteria[${index}].description`, LIMITS.criterionDescription);
    if (description.error) return description;
    const key = name.value.toLowerCase();
    if (seen.has(key)) return fail(`Criterion names must be unique: "${name.value}" appears more than once.`);
    seen.add(key);
    value.push({ name: name.value, description: description.value });
  }
  return { value };
}

export function parseRubricBody(body) {
  if (!isBody(body)) return fail("Send a JSON body with title, assignmentInstructions and criteria.");
  const title = checkText(body.title, "title", LIMITS.rubricTitle);
  if (title.error) return title;
  const instructions = checkText(body.assignmentInstructions, "assignmentInstructions", LIMITS.instructions);
  if (instructions.error) return instructions;
  const criteria = parseCriteria(body.criteria);
  if (criteria.error) return criteria;
  return { value: { title: title.value, assignmentInstructions: instructions.value, criteria: criteria.value } };
}

export function parseSubmissionBody(body) {
  if (!isBody(body)) return fail("Send a JSON body with rubricId, projectName and summary.");
  if (!isObjectId(body.rubricId)) return fail("rubricId must be a valid MongoDB ObjectId.");
  const projectName = checkText(body.projectName, "projectName", LIMITS.projectName);
  if (projectName.error) return projectName;
  const studentLabel = optionalText(body.studentLabel, "studentLabel", LIMITS.studentLabel);
  if (studentLabel.error) return studentLabel;
  const summary = checkText(body.summary, "summary", LIMITS.summary);
  if (summary.error) return summary;

  // Code keeps its inner indentation; only trailing blank space is dropped.
  let codeExcerpt = "";
  if (body.codeExcerpt !== undefined && body.codeExcerpt !== null) {
    if (typeof body.codeExcerpt !== "string") return fail("codeExcerpt must be a string.");
    codeExcerpt = body.codeExcerpt.replace(/^\s*\n/, "").trimEnd();
    if (codeExcerpt.length > LIMITS.codeExcerpt.max) {
      return fail(`codeExcerpt must be at most ${count(LIMITS.codeExcerpt.max)} characters.`);
    }
  }

  return {
    value: {
      rubric: body.rubricId,
      projectName: projectName.value,
      studentLabel: studentLabel.value,
      summary: summary.value,
      codeExcerpt,
    },
  };
}

export function parseApproveBody(body) {
  if (!isBody(body)) return fail("Send a JSON body with finalFeedback.");
  return checkText(body.finalFeedback, "finalFeedback", LIMITS.finalFeedback);
}

export function parseStatusFilter(query) {
  const { status } = query ?? {};
  if (status === undefined || status === "") return { value: undefined };
  if (typeof status !== "string" || !SUBMISSION_STATUSES.includes(status)) {
    return fail(`status must be one of ${SUBMISSION_STATUSES.join(", ")}.`);
  }
  return { value: status };
}

// router.param handler: a malformed :id is a 400 before any database query.
export function requireObjectIdParam(req, res, next, id) {
  if (!isObjectId(id)) return res.status(400).json({ error: "The id in the URL must be a valid MongoDB ObjectId." });
  next();
}
