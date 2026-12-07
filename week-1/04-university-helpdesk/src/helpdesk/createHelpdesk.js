import { createTrace } from "../agent/middleware.js";
import { LIMITS } from "../limits.js";
import { buildQuestionMessages } from "../prompts/helpdeskPrompt.js";
import { withDeadline } from "../utils/deadline.js";
import { createRequestId, formatSeconds, oneLine, plural } from "../utils/logger.js";
import { unverifiedResponse } from "./disclosures.js";
import { finalAnswerText, summariseToolUse } from "./evidence.js";

/** Raised when the agent finishes without any answer text. */
export class EmptyAnswerError extends Error {
  constructor() {
    super("The agent returned an empty answer.");
    this.name = "EmptyAnswerError";
  }
}

/**
 * Builds `ask(question) → Promise<string>`, the whole pipeline for one
 * request: agent run(s) under a deadline, then the grounding guard. Every
 * collaborator is injected so the pipeline runs offline in tests.
 *
 * Grounding guard: every answer must rest on at least one real tool result.
 * - The run made no tool call at all → retry once with a firmer instruction.
 * - Still no successful lookup → return a fixed "couldn't verify" reply
 *   instead of the model's ungrounded text.
 * This applies to every prompt, including small talk: a helpdesk that only
 * answers from records is easier to trust than one that guesses which
 * questions are "obviously" not about the university.
 *
 * @param deps.runAgent    ({ messages, trace, signal }) → messages of one agent run
 * @param deps.logger      trace logger (see utils/logger.js)
 * @param deps.deadlineMs  overall time limit for one request
 */
export function createHelpdesk({
  runAgent,
  logger,
  deadlineMs,
  maxToolCalls = LIMITS.MAX_TOOL_CALLS_PER_REQUEST,
  createId = createRequestId,
  now,
}) {
  async function answer(question, trace, signal) {
    let messages = await runAgent({ messages: buildQuestionMessages(question), trace, signal });
    let toolUse = summariseToolUse(messages);

    if (toolUse.calls === 0) {
      logger.guard(trace.id, "no tool call was made → retrying once with a firmer instruction");
      messages = await runAgent({ messages: buildQuestionMessages(question, { requireLookup: true }), trace, signal });
      toolUse = summariseToolUse(messages);
    }

    if (toolUse.lookups === 0) {
      logger.guard(trace.id, "no university record was consulted → returning the couldn't-verify reply");
      return unverifiedResponse();
    }

    const text = finalAnswerText(messages);
    if (!text) {
      throw new EmptyAnswerError();
    }
    return text;
  }

  return async function ask(question) {
    const id = createId();
    logger.agent(id, `question: "${oneLine(question, 80)}"`);

    const trace = createTrace({ id, logger, maxToolCalls, ...(now && { now }) });
    try {
      const text = await withDeadline((signal) => answer(question, trace, signal), deadlineMs);
      logger.agent(
        id,
        `done in ${formatSeconds(trace.now() - trace.startedAt)} · ` +
          `${plural(trace.toolCalls, "tool call")}` +
          `${trace.blockedToolCalls ? ` (+${trace.blockedToolCalls} blocked)` : ""} · ` +
          `${plural(trace.modelCalls, "model call")}`,
      );
      return text;
    } catch (error) {
      const elapsed = formatSeconds(trace.now() - trace.startedAt);
      logger.error(id, `request failed after ${elapsed}: ${oneLine(error?.message ?? "unknown error", 160)}`);
      throw error;
    }
  };
}
