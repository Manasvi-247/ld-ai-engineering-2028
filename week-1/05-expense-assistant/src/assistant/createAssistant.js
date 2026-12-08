import { createTrace } from "../agent/middleware.js";
import { LIMITS } from "../limits.js";
import { buildAmountsNotice, buildQuestionMessages, LOOKUP_REQUIRED_NOTICE } from "../prompts/expensePrompt.js";
import { withDeadline } from "../utils/deadline.js";
import { createRequestId, formatSeconds, oneLine, plural } from "../utils/logger.js";
import { pendingNotices, unverifiedResponse, verifiedSummary } from "./disclosures.js";
import { collectEvidence, finalAnswerText, mergeEvidence } from "./evidence.js";
import { checkAmounts, collectBackedAmounts } from "./numbersGuard.js";

/** Raised when the agent finishes without any answer text. */
export class EmptyAnswerError extends Error {
  constructor() {
    super("The agent returned an empty answer.");
    this.name = "EmptyAnswerError";
  }
}

const quoted = (amounts) => amounts.map(({ text }) => `"${text}"`).join(", ");

/**
 * Builds `ask(question) → Promise<string>`, the whole pipeline for one chat
 * request: agent run(s) under a deadline, then two guards. Every collaborator
 * is injected so the pipeline runs offline in tests.
 *
 * 1. Grounding guard: the answer must rest on at least one real tool result.
 *    No tool call at all → retry once with a firmer instruction. Still no
 *    successful tool result → a fixed "couldn't verify" reply.
 * 2. Numbers guard: every amount in the answer must be a number the tools
 *    returned in this request. Unbacked amounts → retry once, listing the
 *    verified amounts. Still unbacked (or the retry was already used) → a
 *    summary written in code from the tool results only.
 *
 * At most one retry run per request, whichever guard needs it first.
 * Finally, every expense that add_expense proposed gets a code-written
 * confirmation notice appended.
 *
 * @param deps.runAgent    ({ messages, trace, signal }) → messages of one agent run
 * @param deps.logger      trace logger (see utils/logger.js)
 * @param deps.deadlineMs  overall time limit for one request
 */
export function createAssistant({
  runAgent,
  logger,
  deadlineMs,
  maxToolCalls = LIMITS.MAX_TOOL_CALLS_PER_REQUEST,
  createId = createRequestId,
  now,
}) {
  async function answer(question, trace, signal) {
    const run = async (notice) => {
      const messages = await runAgent({ messages: buildQuestionMessages(question, { notice }), trace, signal });
      return { messages, evidence: collectEvidence(messages) };
    };

    let { messages, evidence } = await run();
    let retryUsed = false;

    if (evidence.calls === 0) {
      logger.guard(trace.id, "no tool call was made → retrying once with a firmer instruction");
      retryUsed = true;
      const retry = await run(LOOKUP_REQUIRED_NOTICE);
      messages = retry.messages;
      evidence = mergeEvidence(evidence, retry.evidence);
    }

    if (evidence.results.length === 0) {
      logger.guard(trace.id, "no expense record was consulted → returning the couldn't-verify reply");
      return unverifiedResponse();
    }

    let text = finalAnswerText(messages);
    if (!text) {
      throw new EmptyAnswerError();
    }

    const backedBy = (results) => collectBackedAmounts(results.map(({ output }) => output));
    let check = checkAmounts(text, backedBy(evidence.results));

    if (check.unbacked.length > 0 && !retryUsed) {
      logger.guard(
        trace.id,
        `${plural(check.unbacked.length, "unbacked amount")}: ${quoted(check.unbacked)} → retrying once with the verified amounts`,
      );
      const notice = buildAmountsNotice(check.unbacked.map((amount) => amount.text), backedBy(evidence.results).labels);
      const retry = await run(notice);
      evidence = mergeEvidence(evidence, retry.evidence);
      text = finalAnswerText(retry.messages);
      check = checkAmounts(text, backedBy(evidence.results));
    }

    if (!text || check.unbacked.length > 0) {
      const reason = text ? `unbacked: ${quoted(check.unbacked)}` : "the retry returned no answer";
      logger.guard(trace.id, `${reason} → returning the summary built from the tool results`);
      text = verifiedSummary(evidence.results);
    } else {
      const count = check.amounts.length;
      logger.guard(trace.id, count > 0 ? `${count}/${plural(count, "amount")} verified` : "no amounts stated");
    }

    return [text, ...pendingNotices(evidence.results)].join("\n\n");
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
