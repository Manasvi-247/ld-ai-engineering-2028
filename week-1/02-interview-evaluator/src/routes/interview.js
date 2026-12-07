import { Router } from "express";
import { buildEvaluationMessages } from "../prompts/evaluationPrompt.js";
import { extractText } from "../utils/extractText.js";
import { validateEvaluationRequest } from "./validateEvaluationRequest.js";

const UPSTREAM_ERROR = "The evaluation service is temporarily unavailable. Please try again later.";

/**
 * Router for /interview. `invokeModel` receives the LangChain messages and
 * resolves to an AI message; it is injected so tests can run without network.
 */
export function createInterviewRouter({ invokeModel }) {
  const router = Router();

  router.post("/evaluate", async (req, res) => {
    const { error, value } = validateEvaluationRequest(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    let text;
    try {
      const aiMessage = await invokeModel(buildEvaluationMessages(value));
      text = extractText(aiMessage);
    } catch (err) {
      // Log only the message: SDK errors can carry request details we do not want in logs.
      console.error(`[evaluate] model call failed: ${err?.message ?? "unknown error"}`);
      return res.status(502).json({ error: UPSTREAM_ERROR });
    }

    if (!text) {
      console.error("[evaluate] model returned an empty response");
      return res.status(502).json({ error: UPSTREAM_ERROR });
    }

    return res.status(200).json({ response: text });
  });

  return router;
}
