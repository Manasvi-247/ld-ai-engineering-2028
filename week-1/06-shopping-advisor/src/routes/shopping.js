import { Router } from "express";
import { validateChatRequest } from "./validateChatRequest.js";

const UPSTREAM_ERROR = "The shopping advisor is temporarily unavailable. Please try again later.";

/**
 * Router for /shopping. `ask(prompt)` resolves to the advisor's final answer
 * text; it is injected so tests run without network. Failure details are
 * logged on the server; the client only gets a generic 502.
 */
export function createShoppingRouter({ ask }) {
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
