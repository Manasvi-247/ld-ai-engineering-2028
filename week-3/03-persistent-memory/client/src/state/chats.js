// Chat state for this browser tab. Saved chats come from the server's list (MongoDB) and load
// their messages lazily the first time they are opened; a new chat stays local until its first
// successful reply, when the server saves it. The tab also keeps the active conversation ID,
// the one request in flight, failed attempts and request traces. Every update is immutable.

// Same rule as the server's stored title (trimmed, whitespace collapsed, first 100 characters),
// so a chat keeps the same title after a refresh. The UI shortens it visually.
const TITLE_LIMIT = 100;
export const DEFAULT_TITLE = "New chat";

const LOADED = { status: "loaded", error: null };
const NOT_LOADED = { status: "idle", error: null };

// A conversation ID is created only here, and this is called only from the lazy state
// initializer (first chat) and the New chat handler, never per request.
export function createChat() {
  return {
    id: crypto.randomUUID(),
    title: DEFAULT_TITLE,
    saved: false,
    updatedAt: Date.now(),
    messages: [],
    requests: [],
    history: LOADED,
  };
}

// A chat listed by the server. Its messages stay on the server until the chat is opened.
function listedChat({ id, title, updatedAt }) {
  return {
    id,
    title: title || DEFAULT_TITLE,
    saved: true,
    updatedAt: Date.parse(updatedAt) || 0,
    messages: [],
    requests: [],
    history: NOT_LOADED,
  };
}

export function titleFrom(text) {
  return text.replace(/\s+/g, " ").trim().slice(0, TITLE_LIMIT);
}

export function initialState() {
  const first = createChat();
  return {
    chats: { [first.id]: first },
    activeId: first.id,
    pending: null,
    list: { status: "loading", error: null },
  };
}

const isEmptyDraft = (chat) => !chat.saved && chat.messages.length === 0;

function updateChat(state, chatId, change) {
  const chat = state.chats[chatId];
  if (!chat) return state;
  return { ...state, chats: { ...state.chats, [chatId]: { ...chat, ...change(chat) } } };
}

function logRequest(chat, trace, outcome, error) {
  if (!trace) return chat.requests;
  return [...chat.requests, { id: crypto.randomUUID(), ...trace, outcome, error: error ?? null }];
}

// Latest activity first, the same order the server lists conversations in.
export function newestFirst(chats) {
  return Object.values(chats).sort((a, b) => b.updatedAt - a.updatedAt);
}

function withoutChat(state, chatId) {
  const { [chatId]: _removed, ...rest } = state.chats;
  const activeId = state.activeId === chatId ? (newestFirst(rest)[0]?.id ?? null) : state.activeId;
  return { ...state, chats: rest, activeId };
}

export function chatReducer(state, action) {
  switch (action.type) {
    case "list_start":
      return { ...state, list: { status: "loading", error: null } };

    // Chats already in this tab win over the list entry, because they may hold messages or a
    // reply that arrived while the list was loading.
    case "list_success": {
      const chats = { ...state.chats };
      for (const conversation of action.conversations) {
        chats[conversation.id] = chats[conversation.id]
          ? { ...chats[conversation.id], saved: true }
          : listedChat(conversation);
      }
      return { ...state, chats, list: { status: "ready", error: null } };
    }

    case "list_failure":
      return { ...state, list: { status: "error", error: action.error } };

    // An untouched new chat holds nothing worth keeping, so a newer one replaces it.
    case "new_chat": {
      const kept = Object.fromEntries(Object.entries(state.chats).filter(([, chat]) => !isEmptyDraft(chat)));
      return { ...state, chats: { ...kept, [action.chat.id]: action.chat }, activeId: action.chat.id };
    }

    case "select":
      if (state.pending || !state.chats[action.chatId]) return state;
      return { ...state, activeId: action.chatId };

    case "history_start":
      return updateChat(state, action.chatId, () => ({ history: { status: "loading", error: null } }));

    case "history_success":
      return updateChat(state, action.chatId, (chat) => ({
        messages: action.messages.map((m) => ({
          id: crypto.randomUUID(),
          role: m.role === "assistant" ? "tutor" : "user",
          text: m.content,
          status: "sent",
        })),
        history: LOADED,
        requests: logRequest(chat, action.trace, "ok"),
      }));

    case "history_failure":
      return updateChat(state, action.chatId, (chat) => ({
        history: { status: "error", error: action.error },
        requests: logRequest(chat, action.trace, "failed", action.error),
      }));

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
    // A 200 means the server stored the pair, so the chat is now saved. Its title becomes the
    // prompt that was saved first, matching the server's insert-only title.
    case "send_success": {
      const next = updateChat(state, action.chatId, (chat) => ({
        title: chat.saved ? chat.title : titleFrom(action.prompt),
        saved: true,
        updatedAt: Date.now(),
        messages: [...chat.messages, { id: crypto.randomUUID(), role: "tutor", text: action.reply, status: "sent" }],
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

    case "log_request":
      return updateChat(state, action.chatId, (chat) => ({
        requests: logRequest(chat, action.trace, action.outcome, action.error),
      }));

    case "remove":
      return withoutChat(state, action.chatId);

    default:
      return state;
  }
}
