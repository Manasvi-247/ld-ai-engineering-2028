import { buildSubmissionPrompt, buildSystemPrompt } from "../prompts/reviewer.prompt.js";
import { addUsage, invokeStructured } from "./model.js";
import { buildReviewSchema, parseReviewJson, toModelSchema } from "./reviewSchema.js";
import { runReviewChecks } from "./reviewChecks.js";
import { renderDraftFeedback } from "./renderFeedback.js";
import { seconds } from "./logger.js";

const MAX_CALLS = 2;

function usageLine(usage) {
  if (!usage) return "no usage reported";
  return `in ${usage.inputTokens} · out ${usage.outputTokens} · cached ${usage.cachedTokens} · total ${usage.totalTokens}`;
}

// Builds the prompt from the saved rubric and submission, calls the model, and runs every
// check. An invalid answer gets one retry with the same prompt; a provider error does not,
// because the client already retries transport errors and a second call would only spend
// quota. It never writes to MongoDB: the controller saves only a returned { ok: true }.
export function createReviewer({ llm, logger, now = Date.now }) {
  async function generateReview({ rubric, submission, attempt }) {
    const rubricNames = rubric.criteria.map((c) => c.name);
    const schema = buildReviewSchema(rubricNames);
    const messages = {
      system: buildSystemPrompt(rubric),
      user: buildSubmissionPrompt(submission),
      responseSchema: toModelSchema(schema),
    };
    const sub = String(submission._id);
    const started = now();
    let usage = null;
    let lastReason = "";

    for (let call = 1; call <= MAX_CALLS; call += 1) {
      let reply;
      try {
        reply = await invokeStructured(llm, messages);
      } catch (error) {
        return { ok: false, kind: "provider", errorName: error?.name || "Error", took: seconds(now() - started) };
      }
      usage = addUsage(usage, reply.usage);
      logger.info("tokens", `review sub=${sub} attempt=${attempt} → ${usageLine(reply.usage)}${call > 1 ? " · retry" : ""}`);

      const parsed = reply.truncated
        ? { ok: false, reason: "output cut off at maxOutputTokens" }
        : parseReviewJson(reply.text, schema);
      const checked = parsed.ok ? runReviewChecks(parsed.value, { rubricNames, submission }) : parsed;
      if (checked.ok) {
        return {
          ok: true,
          structured: checked.structured,
          flags: checked.flags,
          draftFeedback: renderDraftFeedback(checked.structured),
          usage,
          took: seconds(now() - started),
        };
      }
      lastReason = checked.reason;
      if (call < MAX_CALLS) logger.info("review", `sub=${sub} → retry: invalid output (${lastReason})`);
    }
    return { ok: false, kind: "invalid", reason: lastReason, usage, took: seconds(now() - started) };
  }

  return { generateReview };
}
