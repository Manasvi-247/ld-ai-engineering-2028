import { STUDY_ASSISTANT_SYSTEM_PROMPT } from "../prompts/ChatSystemPrompt.js";
import { addMessage, getHistory } from "../services/memory.service.js";
import { messageText } from "../services/planner.service.js";

const MAX_PROMPT = 4000;

export function createChatController({ llm, logger }) {
  async function chat(req, res) {
    const { prompt, conversationId } = req.body ?? {};

    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ error: "A non-empty prompt is required." });
    }
    if (prompt.length > MAX_PROMPT) {
      return res.status(400).json({ error: `The prompt must be at most ${MAX_PROMPT} characters.` });
    }
    if (conversationId !== undefined && (typeof conversationId !== "string" || conversationId.length > 100)) {
      return res.status(400).json({ error: "conversationId must be a short string." });
    }

    const question = prompt.trim();
    const messages = [
      { role: "system", content: STUDY_ASSISTANT_SYSTEM_PROMPT },
      ...getHistory(conversationId),
      { role: "user", content: question },
    ];

    let answer;
    try {
      answer = messageText(await llm.invoke(messages)).trim();
    } catch (error) {
      logger.error("chat", `model call failed (${error.name})`);
      return res.status(502).json({ error: "The assistant is unavailable. Try again in a moment." });
    }
    if (!answer) return res.status(502).json({ error: "The assistant returned an empty answer." });

    addMessage(conversationId, "user", question);
    addMessage(conversationId, "assistant", answer);
    return res.json({ response: answer });
  }

  return { chat };
}
