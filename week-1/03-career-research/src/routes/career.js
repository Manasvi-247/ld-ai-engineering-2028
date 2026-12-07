import { Router } from "express";
import { validateCareerRequest } from "./validateCareerRequest.js";

const UPSTREAM_ERROR = "The career research service is temporarily unavailable. Please try again later.";

/**
 * Router for /career. `analyze` takes a validated profile and resolves to the
 * final answer text; it is injected so tests can run without network. The
 * analyzer logs failure details on the server; the client only gets a
 * generic 502.
 */
export function createCareerRouter({ analyze }) {
  const router = Router();

  router.post("/analyze", async (req, res) => {
    const { error, value } = validateCareerRequest(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    let text;
    try {
      text = await analyze(value);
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
