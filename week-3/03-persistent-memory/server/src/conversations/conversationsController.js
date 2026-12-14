import { isValidConversationId, URL_ID_ERROR } from "../routes/validation.js";
import { errorName, plural } from "../utils/logger.js";

export const LIST_FAILED = "Conversations couldn't be loaded. Try again.";
export const MESSAGES_FAILED = "The conversation couldn't be loaded. Try again.";
export const NOT_FOUND = "Conversation not found.";

/**
 * The history API: plain database reads, no model call. The conversation id only
 * selects which history is returned; it is not an account and proves no ownership.
 */
export function createConversationsController({ store, logger }) {
  async function list(req, res) {
    try {
      const conversations = await store.listConversations();
      logger.info("api", `GET /api/conversations → ${plural(conversations.length, "conversation")}`);
      return res.status(200).json(conversations);
    } catch (error) {
      logger.error("db", `GET /api/conversations → 500 read failed (${errorName(error)})`);
      return res.status(500).json({ error: LIST_FAILED });
    }
  }

  async function messages(req, res) {
    const { id } = req.params;
    if (!isValidConversationId(id)) {
      logger.info("api", "GET /api/conversations/:id/messages → 400 invalid id");
      return res.status(400).json({ error: URL_ID_ERROR });
    }
    const route = `GET /api/conversations/${id}/messages`;
    try {
      const found = await store.getMessages(id);
      if (!found) {
        logger.info("api", `${route} → 404 unknown conversation`);
        return res.status(404).json({ error: NOT_FOUND });
      }
      logger.info("api", `${route} → ${plural(found.length, "message")}`);
      return res.status(200).json({ conversationId: id, messages: found });
    } catch (error) {
      logger.error("db", `${route} → 500 read failed (${errorName(error)})`);
      return res.status(500).json({ error: MESSAGES_FAILED });
    }
  }

  return Object.freeze({ list, messages });
}
