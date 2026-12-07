/**
 * Request validation for POST /career/analyze.
 * Runs before any model or search call so invalid input never costs a request.
 * Each check is a small pure function so it can be unit tested on its own.
 */

/** Maximum trimmed length per text field, to keep prompts and log lines bounded. */
export const FIELD_LIMITS = Object.freeze({
  targetRole: 100,
  experienceLevel: 50,
  location: 100,
});

export const SKILL_LIMITS = Object.freeze({ maxItems: 30, maxLength: 50 });

export const WEEKS = Object.freeze({ min: 1, max: 52, default: 4 });

const TEXT_FIELDS = Object.freeze(["targetRole", "experienceLevel", "location"]);

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns an error message for one required text field, or null when it is valid. */
export function checkTextField(name, value, maxLength = FIELD_LIMITS[name]) {
  if (value === undefined || value === null) {
    return `"${name}" is required.`;
  }
  if (typeof value !== "string") {
    return `"${name}" must be a string.`;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return `"${name}" must not be empty or whitespace only.`;
  }
  if (trimmed.length > maxLength) {
    return `"${name}" must be at most ${maxLength} characters.`;
  }
  return null;
}

/**
 * Validates currentSkills. An empty array is allowed (a beginner).
 * @returns {{ error: string } | { value: string[] }} trimmed skills, with
 *   case-insensitive duplicates removed (the first spelling is kept).
 */
export function normaliseSkills(value) {
  if (value === undefined || value === null) {
    return { error: `"currentSkills" is required (use [] if you have none yet).` };
  }
  if (!Array.isArray(value)) {
    return { error: `"currentSkills" must be an array of strings.` };
  }
  if (value.length > SKILL_LIMITS.maxItems) {
    return { error: `"currentSkills" must have at most ${SKILL_LIMITS.maxItems} items.` };
  }

  const skills = [];
  const seen = new Set();
  for (const [index, item] of value.entries()) {
    const error = checkTextField(`currentSkills[${index}]`, item, SKILL_LIMITS.maxLength);
    if (error) {
      return { error };
    }
    const skill = item.trim();
    const key = skill.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      skills.push(skill);
    }
  }
  return { value: skills };
}

/**
 * Validates the optional weeksAvailable (bonus). Absent means the default of
 * 4 weeks; if sent it must be a JSON integer from 1 to 52 (not a string).
 */
export function checkWeeksAvailable(body) {
  if (!Object.hasOwn(body, "weeksAvailable")) {
    return { value: WEEKS.default };
  }
  const weeks = body.weeksAvailable;
  if (typeof weeks !== "number" || !Number.isInteger(weeks) || weeks < WEEKS.min || weeks > WEEKS.max) {
    return { error: `"weeksAvailable" must be an integer from ${WEEKS.min} to ${WEEKS.max}.` };
  }
  return { value: weeks };
}

/**
 * Validates and normalises the request body.
 * @returns {{ error: string } | { value: { targetRole, experienceLevel,
 *   location, currentSkills, weeksAvailable } }} Unknown fields are dropped.
 */
export function validateCareerRequest(body) {
  if (!isPlainObject(body)) {
    return { error: "Request body must be a JSON object." };
  }

  for (const name of TEXT_FIELDS) {
    const error = checkTextField(name, body[name]);
    if (error) {
      return { error };
    }
  }

  const skills = normaliseSkills(body.currentSkills);
  if (skills.error) {
    return { error: skills.error };
  }

  const weeks = checkWeeksAvailable(body);
  if (weeks.error) {
    return { error: weeks.error };
  }

  return {
    value: {
      targetRole: body.targetRole.trim(),
      experienceLevel: body.experienceLevel.trim(),
      location: body.location.trim(),
      currentSkills: skills.value,
      weeksAvailable: weeks.value,
    },
  };
}
