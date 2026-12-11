import { invokeModel } from "../llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../prompts/tutorPrompt.js";
import { isValidConversationId, parseChatBody, URL_ID_ERROR } from "../routes/validation.js";
import { plural, seconds } from "../utils/logger.js";
import { buildModelMessages } from "./buildModelMessages.js";
import { planContext } from "./contextPlan.js";
import { normalizeText } from "./normalizeText.js";
import { summarize, wordCount } from "./summarizer.js";
import { describeModelInput, describeTokens, describeUsage } from "./trace.js";

export const TUTOR_FAILED = "The tutor couldn't reply. Nothing was saved.";
export const SUMMARY_OFF = Object.freeze({ enabled: false, minBatch: 4 });

/**
 * Order inside `chat` is fixed:
 *   validate → read history and summary → plan the context (window + summary)
 *   → summarise older turns if a batch is due → assemble messages → call the model
 *   → only on a non-empty reply, store the user and assistant messages together,
 *     then the updated summary.
 * A failure anywhere before the store leaves the history AND the summary exactly
 * as they were. A failed summary never fails the request: those turns are sent
 * in full instead. The window limits only what is sent; the full history stays stored.
 */
export function createTutorController({
  memory,
  model,
  summaryModel = model,
  timeoutMs,
  historyWindow,
  summary = SUMMARY_OFF,
  logger,
  now = Date.now,
}) {
  const historyLabel = memory.mode === "array" ? "shared history" : "history";

  /** Runs the summariser when a batch is due. Returns what to send and what to commit after success. */
  async function prepareContext(conversationId, history) {
    const conv = `conv=${conversationId}`;
    const plan = planContext(history, memory.getSummary(conversationId), { window: historyWindow, summary });
    if (!plan.toSummarize) return { ...plan, commit: null };

    const { messages: older, newCount } = plan.toSummarize;
    const started = now();
    const outcome = await summarize(summaryModel, plan.toSummarize, { timeoutMs });
    const took = seconds(now() - started);
    if (!outcome.ok) {
      logger.error("memory", `${conv} → summary ${outcome.reason} · ${took} · falling back: ${plural(older.length, "older message")} sent in full`);
      return { ...plan, commit: null };
    }
    logger.info(
      "memory",
      `${conv} → summarised ${plural(older.length, "older message")} · summary ${wordCount(outcome.text)} words · ${describeUsage(outcome.usage)} · model ${took}`,
    );
    return {
      sendFrom: newCount,
      summaryText: outcome.text,
      covered: newCount,
      commit: { summary: outcome.text, summarizedCount: newCount },
    };
  }

  async function chat(req, res) {
    const parsed = parseChatBody(req.body);
    if (parsed.error) {
      logger.info("tutor", `chat → 400 ${parsed.error} (no model call)`);
      return res.status(400).json({ error: parsed.error });
    }
    const { conversationId, prompt } = parsed.value;
    const conv = `conv=${conversationId}`;

    const history = memory.get(conversationId);
    const context = await prepareContext(conversationId, history);
    const sent = history.slice(context.sendFrom);
    const messages = buildModelMessages({ systemPrompt: TUTOR_SYSTEM_PROMPT, summary: context.summaryText, history: sent, prompt });
    logger.info(
      "trace",
      `${memory.mode} ${conv} → ${describeModelInput(messages, {
        notSent: context.sendFrom,
        window: historyWindow,
        summarized: context.covered,
      })}`,
    );

    const started = now();
    let result;
    try {
      result = await invokeModel(model, messages, { timeoutMs });
    } catch (error) {
      const reason = error?.name === "TimeoutError" ? "timed out" : `failed (${error?.name ?? "Error"})`;
      logger.error(
        "tutor",
        `${conv} → 502 model ${reason} · ${seconds(now() - started)} · ${historyLabel} unchanged (${plural(history.length, "message")})`,
      );
      return res.status(502).json({ error: TUTOR_FAILED });
    }
    const took = seconds(now() - started);
    const reply = normalizeText(result.text);

    if (!reply) {
      logger.error(
        "tutor",
        `${conv} → 502 empty reply · model ${took} · ${historyLabel} unchanged (${plural(history.length, "message")})`,
      );
      return res.status(502).json({ error: TUTOR_FAILED });
    }

    // Both messages in one call, so a conversation never holds a question without its answer.
    const stored = memory.append(conversationId, [
      { role: "user", content: prompt },
      { role: "assistant", content: reply },
    ]);
    // The summary is committed only now, after the reply succeeded, and only if it
    // still fits the stored history (a clear during this turn makes it stale).
    if (context.commit) memory.setSummary(conversationId, context.commit);
    const after = memory.mode === "stateless" ? "nothing stored (stateless)" : `${historyLabel} now ${plural(stored, "message")}`;
    logger.info("tutor", `${conv} → reply ${reply.length} chars · model ${took} · ${after}`);
    logger.info(
      "tokens",
      `${conv} → ${describeTokens({
        ...result,
        sent: sent.length,
        stored: history.length,
        ...(summary.enabled && { summary: Boolean(context.summaryText) }),
      })}`,
    );
    return res.status(200).json({ conversationId, response: reply });
  }

  function clearConversation(req, res) {
    const { id } = req.params;
    if (!isValidConversationId(id)) {
      logger.info("memory", "clear → 400 invalid id (nothing cleared)");
      return res.status(400).json({ error: URL_ID_ERROR });
    }

    const removed = memory.clear(id);
    const outcome = {
      stateless: "no-op: stateless mode stores nothing",
      array: `cleared the SHARED array: ${plural(removed, "message")} from every conversation`,
      map: removed ? `cleared ${plural(removed, "message")} · other conversations untouched` : "nothing stored for this id",
    }[memory.mode];
    logger.info("memory", `conv=${id} → 204 ${outcome}`);
    return res.status(204).end();
  }

  return Object.freeze({ chat, clearConversation });
}
