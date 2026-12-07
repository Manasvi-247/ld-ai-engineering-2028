import { Router } from "express";
import { buildSupportPrompt } from "../prompts/supportPrompt.js";
import { validateReplyRequest } from "./validateReplyRequest.js";

const UPSTREAM_ERROR = "The reply could not be generated right now. Please try again later.";

/**
 * Routes for drafting support replies.
 *
 * @param {object} deps
 * @param {(prompt: { systemInstruction: string, contents: string }) => Promise<string>} deps.generateText
 *   Model call, injected so tests can run without the network.
 * @param {Pick<Console, "error">} deps.logger
 */
export function createSupportRouter({ generateText, logger }) {
  const router = Router();

  router.post("/reply", async (req, res) => {
    // Validate before the paid model call; invalid requests never reach Gemini.
    const { value, error } = validateReplyRequest(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    let reply;
    try {
      reply = await generateText(buildSupportPrompt(value));
    } catch (err) {
      // Log server-side only; the client gets a generic message, never SDK details.
      logger.error("[support] Model call failed:", err?.message ?? err);
      return res.status(502).json({ error: UPSTREAM_ERROR });
    }

    if (typeof reply !== "string" || !reply.trim()) {
      logger.error("[support] Model returned no text.");
      return res.status(502).json({ error: UPSTREAM_ERROR });
    }

    return res.status(200).json({ response: reply.trim() });
  });

  return router;
}
