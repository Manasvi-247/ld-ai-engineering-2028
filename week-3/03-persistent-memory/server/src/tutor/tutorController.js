import { invokeModel } from "../llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../prompts/tutorPrompt.js";
import { isValidConversationId, parseChatBody, URL_ID_ERROR } from "../routes/validation.js";
import { errorName, oneLine, plural, seconds } from "../utils/logger.js";
import { buildModelMessages } from "./buildModelMessages.js";
import { planContext } from "./contextPlan.js";
import { normalizeText } from "./normalizeText.js";
import { summarize, wordCount } from "./summarizer.js";
import { describeModelInput, describeTokens, describeUsage } from "./trace.js";

export const TUTOR_FAILED = "The tutor couldn't reply. Nothing was saved.";
export const LOAD_FAILED = "The conversation couldn't be loaded. Nothing was sent to the tutor.";
export const SAVE_FAILED = "The reply couldn't be saved, so it wasn't shown. Try again.";
export const DELETE_FAILED = "The conversation couldn't be deleted. Try again.";
export const SUMMARY_OFF = Object.freeze({ enabled: false, minBatch: 4 });

// Title preview length in the [db] line: enough to recognise the conversation.
const TITLE_PREVIEW = 40;

/** What a failed turn write left behind, for the [db] line. */
function describeWriteFailure(error) {
  if (error?.stage !== "messages") return "nothing written";
  const parts = [];
  if (error.conversationCreated) {
    parts.push(error.conversationRemoved ? "new conversation removed again" : "new conversation left without messages");
  } else {
    parts.push("updatedAt moved, no messages added");
  }
  if (!error.messagesRemoved) parts.push("cleanup of this turn's messages failed");
  return parts.join(" · ");
}

/**
 * Order inside `chat` is fixed:
 *   validate → read history and summary from MongoDB → plan the context (window +
 *   summary) → summarise older turns if a batch is due → assemble messages → call
 *   the model → only on a non-empty reply, save the turn (conversation upsert, then
 *   the two messages), then the updated summary → 200.
 * Provider errors (502) and database errors (500) are handled in separate places
 * and logged under different tags ([tutor] vs [db]). A failure anywhere before the
 * save writes nothing; a failed save is never reported as success.
 */
export function createTutorController({
  store,
  model,
  summaryModel = model,
  timeoutMs,
  historyWindow,
  summary = SUMMARY_OFF,
  logger,
  now = Date.now,
}) {
  /** Runs the summariser when a batch is due. Returns what to send and what to commit after success. */
  async function prepareContext(conversationId, history, storedSummary) {
    const conv = `conv=${conversationId}`;
    const plan = planContext(history, storedSummary, { window: historyWindow, summary });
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

  /** History and summary for this conversation only; null (after a 500) when MongoDB fails. */
  async function loadConversation(conversationId, res) {
    const conv = `conv=${conversationId}`;
    const started = now();
    try {
      const [history, storedSummary] = await Promise.all([store.getHistory(conversationId), store.getSummary(conversationId)]);
      logger.info("db", `${conv} → history ${plural(history.length, "message")} (lean, role/content) · ${now() - started}ms`);
      return { history, storedSummary };
    } catch (error) {
      logger.error("db", `${conv} → 500 read failed (${errorName(error)}) · nothing sent to the tutor`);
      res.status(500).json({ error: LOAD_FAILED });
      return null;
    }
  }

  /** Saves the turn; false (after a 500) when MongoDB fails. */
  async function saveTurn(conversationId, prompt, reply, res) {
    const conv = `conv=${conversationId}`;
    let saved;
    try {
      saved = await store.appendTurn(conversationId, prompt, reply);
    } catch (error) {
      logger.error(
        "db",
        `${conv} → 500 write failed after reply (${errorName(error.cause ?? error)}) · reply not shown · ${describeWriteFailure(error)}`,
      );
      res.status(500).json({ error: SAVE_FAILED });
      return null;
    }
    const count = saved.messageCount === null ? "?" : saved.messageCount;
    logger.info(
      "db",
      saved.conversationCreated
        ? `${conv} → new conversation ${JSON.stringify(oneLine(prompt, TITLE_PREVIEW))} · messages now ${count}`
        : `${conv} → existing conversation · messages now ${count} · title kept`,
    );
    return saved;
  }

  async function chat(req, res) {
    const parsed = parseChatBody(req.body);
    if (parsed.error) {
      logger.info("tutor", `chat → 400 ${parsed.error} (no model call)`);
      return res.status(400).json({ error: parsed.error });
    }
    const { conversationId, prompt } = parsed.value;
    const conv = `conv=${conversationId}`;

    const loaded = await loadConversation(conversationId, res);
    if (!loaded) return undefined;
    const { history, storedSummary } = loaded;

    const context = await prepareContext(conversationId, history, storedSummary);
    const sent = history.slice(context.sendFrom);
    const messages = buildModelMessages({ systemPrompt: TUTOR_SYSTEM_PROMPT, summary: context.summaryText, history: sent, prompt });
    logger.info(
      "trace",
      `${conv} → ${describeModelInput(messages, {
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
      const reason = error?.name === "TimeoutError" ? "timed out" : `failed (${errorName(error)})`;
      logger.error(
        "tutor",
        `${conv} → 502 model ${reason} · ${seconds(now() - started)} · history unchanged (${plural(history.length, "message")})`,
      );
      return res.status(502).json({ error: TUTOR_FAILED });
    }
    const took = seconds(now() - started);
    const reply = normalizeText(result.text);

    if (!reply) {
      logger.error("tutor", `${conv} → 502 empty reply · model ${took} · history unchanged (${plural(history.length, "message")})`);
      return res.status(502).json({ error: TUTOR_FAILED });
    }

    const saved = await saveTurn(conversationId, prompt, reply, res);
    if (!saved) return undefined;

    // The summary is committed only now, after the turn is saved. It is an
    // optimisation, not part of the turn: if it can't be saved the reply still
    // stands (it is stored) and the next turn simply summarises again.
    if (context.commit) {
      try {
        await store.setSummary(conversationId, context.commit);
      } catch (error) {
        logger.error("memory", `${conv} → summary not saved (${errorName(error)}) · turn saved; the next turn summarises again`);
      }
    }
    const count = saved.messageCount === null ? "?" : saved.messageCount;
    logger.info("tutor", `${conv} → reply ${reply.length} chars · model ${took} · history now ${plural(count, "message")}`);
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

  async function deleteConversation(req, res) {
    const { id } = req.params;
    if (!isValidConversationId(id)) {
      logger.info("api", "DELETE /api/tutor/conversations/:id → 400 invalid id (nothing deleted)");
      return res.status(400).json({ error: URL_ID_ERROR });
    }
    try {
      const removed = await store.deleteConversation(id);
      const outcome = removed.conversation
        ? `deleted conversation + ${plural(removed.messages, "message")} · other conversations untouched`
        : "nothing stored for this id";
      logger.info("db", `conv=${id} → 204 ${outcome}`);
      return res.status(204).end();
    } catch (error) {
      logger.error("db", `conv=${id} → 500 delete failed (${errorName(error)})`);
      return res.status(500).json({ error: DELETE_FAILED });
    }
  }

  return Object.freeze({ chat, deleteConversation });
}
