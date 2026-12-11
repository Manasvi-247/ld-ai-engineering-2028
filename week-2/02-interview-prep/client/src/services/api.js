const BASE = import.meta.env.VITE_API_URL || "/api";

// Carries the HTTP status and the server's own message so screens can react to
// 400 / 404 / 500 / 502 separately and show what the server said.
export class ApiError extends Error {
  constructor(status, message, body = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

async function request(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the Interview Prep server. Check that it is running on port 8002.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.error || `Request failed with status ${res.status}.`;
    throw new ApiError(res.status, message, data ?? {});
  }
  return data;
}

const enc = encodeURIComponent;

export const api = {
  createProfile: ({ role, experienceLevel, topics }) =>
    request("/profiles", { method: "POST", body: { role, experienceLevel, topics } }),
  listProfiles: () => request("/profiles"),
  getProfile: (id) => request(`/profiles/${enc(id)}`),

  generatePractice: ({ profileId, questionCount, interviewType }) =>
    request("/practice/generate", { method: "POST", body: { profileId, questionCount, interviewType } }),
  listPracticeSets: (profileId) => request(`/profiles/${enc(profileId)}/practice-sets`),

  reviewAnswer: ({ profileId, question, answer, rubric, practiceSetId, questionNumber }) =>
    request("/practice/review", {
      method: "POST",
      body: { profileId, question, answer, rubric, practiceSetId, questionNumber },
    }),
  listReviews: (profileId, rubric) =>
    request(`/profiles/${enc(profileId)}/reviews${rubric ? `?rubric=${enc(rubric)}` : ""}`),

  getOverview: () => request("/overview"),
};
