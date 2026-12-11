// Chat state for this browser tab: the active conversation ID, a keyed collection of chat
// records and the one request in flight. Nothing here is written to browser storage, so a
// refresh starts with a fresh list. Every update is immutable.

const TITLE_LIMIT = 42;
export const DEFAULT_TITLE = "New chat";

// A conversation ID is created only here, and this is called only from the lazy state
// initializer (first chat) and the New chat handler, never per request.
export function createChat() {
  return { id: crypto.randomUUID(), title: DEFAULT_TITLE, createdAt: Date.now(), messages: [], requests: [] };
}

export function titleFrom(text) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > TITLE_LIMIT ? `${flat.slice(0, TITLE_LIMIT - 1).trimEnd()}…` : flat;
}

export function initialState() {
  const first = createChat();
  return { chats: { [first.id]: first }, activeId: first.id, pending: null };
}

function updateChat(state, chatId, change) {
  const chat = state.chats[chatId];
  if (!chat) return state;
  return { ...state, chats: { ...state.chats, [chatId]: { ...chat, ...change(chat) } } };
}

function logRequest(chat, trace, outcome, error) {
  if (!trace) return chat.requests;
  return [...chat.requests, { id: crypto.randomUUID(), ...trace, outcome, error: error ?? null }];
}

export function newestFirst(chats) {
  return Object.values(chats).sort((a, b) => b.createdAt - a.createdAt);
}

export function chatReducer(state, action) {
  switch (action.type) {
    case "new_chat":
      return { ...state, chats: { ...state.chats, [action.chat.id]: action.chat }, activeId: action.chat.id };

    case "select":
      if (state.pending || !state.chats[action.chatId]) return state;
      return { ...state, activeId: action.chatId };

    case "send_start": {
      const next = updateChat(state, action.chatId, (chat) => ({
        title: chat.messages.some((m) => m.role === "user") ? chat.title : titleFrom(action.message.text),
        messages: [...chat.messages, action.message],
      }));
      return { ...next, pending: { chatId: action.chatId, messageId: action.message.id } };
    }

    case "retry_start": {
      const next = updateChat(state, action.chatId, (chat) => ({
        messages: chat.messages.map((m) => (m.id === action.messageId ? { ...m, status: "sent", error: null } : m)),
      }));
      return { ...next, pending: { chatId: action.chatId, messageId: action.messageId } };
    }

    // The reply goes to the chat that sent the request (action.chatId), whichever chat is open.
    case "send_success": {
      const next = updateChat(state, action.chatId, (chat) => ({
        messages: [...chat.messages, { id: crypto.randomUUID(), role: "tutor", text: action.reply, at: Date.now() }],
        requests: logRequest(chat, action.trace, "ok"),
      }));
      return { ...next, pending: null };
    }

    // A failed request never becomes a tutor message; the user's message is marked instead.
    case "send_failure": {
      const next = updateChat(state, action.chatId, (chat) => ({
        messages: chat.messages.map((m) => (m.id === action.messageId ? { ...m, status: "failed", error: action.error } : m)),
        requests: logRequest(chat, action.trace, "failed", action.error),
      }));
      return { ...next, pending: null };
    }

    case "clear_messages":
      return updateChat(state, action.chatId, (chat) => ({
        messages: [],
        requests: logRequest(chat, action.trace, "ok"),
      }));

    case "log_request":
      return updateChat(state, action.chatId, (chat) => ({
        requests: logRequest(chat, action.trace, action.outcome, action.error),
      }));

    case "remove": {
      const { [action.chatId]: _removed, ...rest } = state.chats;
      const activeId = state.activeId === action.chatId ? (newestFirst(rest)[0]?.id ?? null) : state.activeId;
      return { ...state, chats: rest, activeId };
    }

    default:
      return state;
  }
}
