import { Router } from "express";
import { validateChatRequest } from "./validateChatRequest.js";

const UPSTREAM_ERROR = "The helpdesk service is temporarily unavailable. Please try again later.";

/**
 * Router for /helpdesk. `ask` takes a validated question and resolves to the
 * final answer text; it is injected so tests can run without network. The
 * helpdesk logs failure details on the server; the client only gets a
 * generic 502.
 */
export function createHelpdeskRouter({ ask }) {
  const router = Router();

  router.post("/chat", async (req, res) => {
    const { error, value } = validateChatRequest(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    let text;
    try {
      text = await ask(value.prompt);
    } catch {
      return res.status(502).json({ error: UPSTREAM_ERROR });
    }

    if (typeof text !== "string" || !text.trim()) {
      return res.status(502).json({ error: UPSTREAM_ERROR });
    }
    return res.status(200).json({ response: text });
  });

  return router;
}
