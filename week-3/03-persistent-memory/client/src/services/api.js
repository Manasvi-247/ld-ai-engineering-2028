const BASE = import.meta.env.VITE_API_URL || "/api";
const UNREACHABLE = "Can't reach the tutor server. Check that it is running on port 8303.";

// Carries the HTTP status, the server's own message and its JSON body (the health check
// answers 503 with a useful body) so the UI can show what the server said.
export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

function fail(status, message, trace, data = null) {
  return Object.assign(new ApiError(status, message, data), { trace });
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
    throw fail(0, UNREACHABLE, { ...trace, status: 0, durationMs: Math.round(performance.now() - started) });
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  const finished = { ...trace, status: res.status, durationMs: Math.round(performance.now() - started) };
  if (!res.ok) {
    // A gateway error without our JSON body means the dev proxy couldn't reach the server.
    const unreachable = !data && [502, 503, 504].includes(res.status);
    const message =
      data?.error || (unreachable ? UNREACHABLE : `Request failed with status ${res.status}.`);
    throw fail(res.status, message, finished, data);
  }
  return { data, trace: finished };
}

const idPath = (id) => encodeURIComponent(id);

// The server stores user turns as "user" and tutor turns as "assistant"; anything else is dropped
// rather than shown with a guessed role.
function toTranscript(messages) {
  return messages
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content }));
}

export const api = {
  // POST /api/tutor/chat → { conversationId, response }
  async chat({ conversationId, prompt }) {
    const { data, trace } = await send("POST", "/tutor/chat", { conversationId, prompt });
    const reply = typeof data?.response === "string" ? data.response.trim() : "";
    if (!reply) throw fail(502, "The tutor sent an empty reply.", trace);
    if (data.conversationId !== conversationId) {
      throw fail(502, "The server answered for a different conversation, so the reply was not shown.", {
        ...trace,
        responseConversationId: data.conversationId,
      });
    }
    return { reply: data.response, trace: { ...trace, responseConversationId: data.conversationId } };
  },

  // GET /api/conversations → [{ id, title, updatedAt }], most recently updated first
  async listConversations() {
    const { data, trace } = await send("GET", "/conversations");
    if (!Array.isArray(data)) throw fail(502, "The server sent an unexpected chat list.", trace);
    const conversations = data
      .filter((c) => typeof c?.id === "string" && c.id)
      .map((c) => ({ id: c.id, title: typeof c.title === "string" ? c.title : "", updatedAt: c.updatedAt }));
    return { conversations, trace };
  },

  // GET /api/conversations/:id/messages → { conversationId, messages: [{ role, content }] }
  async getMessages(conversationId) {
    const { data, trace } = await send("GET", `/conversations/${idPath(conversationId)}/messages`);
    if (data?.conversationId !== conversationId || !Array.isArray(data.messages)) {
      throw fail(502, "The server sent messages for a different conversation, so they were not shown.", trace);
    }
    return { messages: toTranscript(data.messages), trace };
  },

  // DELETE /api/tutor/conversations/:id → 204 (idempotent): removes the conversation and its messages
  async deleteConversation(conversationId) {
    const { trace } = await send("DELETE", `/tutor/conversations/${idPath(conversationId)}`);
    return { trace };
  },

  // GET /api/tutor/health → { status, db, historyWindowMessages, summaryEnabled, summaryMinBatch }.
  // A 503 still carries the body (db "down"), which is exactly what the UI needs to show.
  async health() {
    try {
      const { data } = await send("GET", "/tutor/health");
      return data;
    } catch (err) {
      if (err.data?.db) return err.data;
      throw err;
    }
  },
};
