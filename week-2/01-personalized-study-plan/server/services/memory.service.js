// In-memory chat history per conversation id. It resets when the server restarts and is
// capped so one long conversation cannot grow the prompt without limit.
const MAX_MESSAGES = 20;
const conversations = new Map();

export function getHistory(conversationId) {
  if (!conversationId) return [];
  return [...(conversations.get(conversationId) ?? [])];
}

export function addMessage(conversationId, role, content) {
  if (!conversationId) return;
  const history = conversations.get(conversationId) ?? [];
  history.push({ role, content });
  conversations.set(conversationId, history.slice(-MAX_MESSAGES));
}
