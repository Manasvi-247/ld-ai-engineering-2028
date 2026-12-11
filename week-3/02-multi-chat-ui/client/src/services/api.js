const BASE = import.meta.env.VITE_API_URL || "/api";
const UNREACHABLE = "Can't reach the tutor server. Check that it is running on port 8302.";

// Carries the HTTP status and the server's own message so the UI can show what the server said.
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Every call returns a small record of what was sent and how it went, so the
// Request details drawer can show the exact JSON, the status and the timing.
async function send(method, path, body) {
  const bodyText = body === undefined ? undefined : JSON.stringify(body);
  const started = performance.now();
  const trace = { method, path: `${BASE}${path}`, bodyText, sentAt: Date.now() };
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: bodyText === undefined ? undefined : { "Content-Type": "application/json" },
      body: bodyText,
    });
  } catch {
    const finished = { ...trace, status: 0, durationMs: Math.round(performance.now() - started) };
    throw Object.assign(new ApiError(0, UNREACHABLE), { trace: finished });
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  const finished = { ...trace, status: res.status, durationMs: Math.round(performance.now() - started) };
  if (!res.ok) {
    // A gateway error without our JSON body means the dev proxy couldn't reach the server.
    const unreachable = !data && [502, 503, 504].includes(res.status);
    const message =
      data?.error || (unreachable ? UNREACHABLE : `Request failed with status ${res.status}.`);
    throw Object.assign(new ApiError(res.status, message), { trace: finished });
  }
  return { data, trace: finished };
}

export const api = {
  // POST /api/tutor/chat → { conversationId, response }
  async chat({ conversationId, prompt }) {
    const { data, trace } = await send("POST", "/tutor/chat", { conversationId, prompt });
    const reply = typeof data?.response === "string" ? data.response.trim() : "";
    if (!reply) {
      throw Object.assign(new ApiError(502, "The tutor sent an empty reply."), { trace });
    }
    if (data.conversationId !== conversationId) {
      throw Object.assign(
        new ApiError(502, "The server answered for a different conversation, so the reply was not shown."),
        { trace: { ...trace, responseConversationId: data.conversationId } },
      );
    }
    return { reply: data.response, trace: { ...trace, responseConversationId: data.conversationId } };
  },

  // DELETE /api/tutor/conversations/:id → 204 (idempotent)
  async clearConversation(conversationId) {
    const { trace } = await send("DELETE", `/tutor/conversations/${encodeURIComponent(conversationId)}`);
    return { trace };
  },
};
