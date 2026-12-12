const BASE = import.meta.env.VITE_API_URL || "/api";

// Carries the HTTP status and the server's own message so screens can react to
// 400 / 404 / 409 / 500 / 502 separately and show what the server said.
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
    throw new ApiError(0, "Can't reach the Review Desk server. Check that it is running on port 8003.");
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
  health: () => request("/health"),
  getOverview: () => request("/overview"),

  listRubrics: () => request("/rubrics"),
  getRubric: (id) => request(`/rubrics/${enc(id)}`),
  createRubric: ({ title, assignmentInstructions, criteria }) =>
    request("/rubrics", { method: "POST", body: { title, assignmentInstructions, criteria } }),

  listSubmissions: () => request("/submissions"),
  getSubmission: (id) => request(`/submissions/${enc(id)}`),
  createSubmission: ({ rubricId, projectName, studentLabel, summary, codeExcerpt }) =>
    request("/submissions", {
      method: "POST",
      body: { rubricId, projectName, studentLabel, summary, codeExcerpt },
    }),

  listReviews: (submissionId) => request(`/submissions/${enc(submissionId)}/reviews`),
  generateReview: (submissionId) => request(`/submissions/${enc(submissionId)}/reviews`, { method: "POST" }),
  approveReview: (reviewId, finalFeedback) =>
    request(`/reviews/${enc(reviewId)}/approve`, { method: "PATCH", body: { finalFeedback } }),
};
