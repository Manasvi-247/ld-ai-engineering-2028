import { Router } from "express";
import { validateChatRequest } from "./validateChatRequest.js";

const UPSTREAM_ERROR = "The expense assistant is temporarily unavailable. Please try again later.";

/**
 * Router for /expenses. Both collaborators are injected so tests run without
 * network:
 * - `ask(prompt)` resolves to the assistant's final answer text. Failure
 *   details are logged on the server; the client only gets a generic 502.
 * - `confirmExpense(id)` applies a pending add_expense change in application
 *   code and returns `{ response }`, or `{ error }` for an unknown, expired
 *   or already used id (400).
 */
export function createExpensesRouter({ ask, confirmExpense }) {
  const router = Router();

  router.post("/chat", async (req, res) => {
    const { error, value } = validateChatRequest(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    if (value.confirmationId) {
      const result = confirmExpense(value.confirmationId);
      return result.error
        ? res.status(400).json({ error: result.error })
        : res.status(200).json({ response: result.response });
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
