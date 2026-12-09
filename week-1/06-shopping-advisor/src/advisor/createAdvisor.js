import { createTrace } from "../agent/middleware.js";
import { products as starterProducts } from "../data/products.js";
import { LIMITS } from "../limits.js";
import { buildQuestionMessages, buildRetryNotice } from "../prompts/shoppingPrompt.js";
import { withDeadline } from "../utils/deadline.js";
import { createRequestId, formatSeconds, oneLine, plural } from "../utils/logger.js";
import { partialSearchFailureNotice, SEARCH_FAILED_NOTICE, sourcesList, unverifiedResponse, verifiedSummary } from "./disclosures.js";
import { collectEvidence, finalAnswerText, mergeEvidence } from "./evidence.js";
import { checkPrices, collectBackedAmounts } from "./priceGuard.js";
import { hasComparisonIntent } from "./searchIntent.js";
import { checkStockDisclosure, outOfStockTerms, stockCorrection } from "./stockGuard.js";
import { stripUnverifiedUrls } from "./urlGuard.js";

/** Raised when the agent finishes without any answer text. */
export class EmptyAnswerError extends Error {
  constructor() {
    super("The agent returned an empty answer.");
    this.name = "EmptyAnswerError";
  }
}

const quoted = (amounts) => amounts.map(({ text }) => `"${text}"`).join(", ");

/**
 * Runs every output guard over one answer:
 * 1. URL guard: links the web search did not return in this request are removed.
 * 2. Price guard: each amount must come from a store tool, or sit in a
 *    sentence citing a retrieved link (an external price).
 * 3. Stock guard: each out-of-stock product must be called out of stock in
 *    every sentence that names it.
 */
export function reviewAnswer(text, evidence, outOfStock) {
  const links = stripUnverifiedUrls(text, evidence.search.urls);
  const backed = collectBackedAmounts(evidence.storeResults.map(({ output }) => output));
  return {
    text: links.text,
    links,
    backed,
    prices: checkPrices(links.text, backed, evidence.search.urls),
    stock: checkStockDisclosure(links.text, outOfStock),
  };
}

function describeProblems({ prices, stock }) {
  const problems = [];
  if (prices.unbacked.length > 0) {
    problems.push(`${plural(prices.unbacked.length, "unbacked amount")}: ${quoted(prices.unbacked)}`);
  }
  if (stock.violations.length > 0) {
    problems.push(`${stock.violations.join(", ")} named without an out-of-stock note`);
  }
  return problems.join(" · ");
}

/** "[guard] … prices: 2 verified, 1 external with link · stock: … · links: …" */
function describeReview({ prices, stock, links }) {
  const priceParts = [
    prices.verified.length && `${prices.verified.length} verified`,
    prices.external.length && `${prices.external.length} external with link`,
  ].filter(Boolean);
  const stockPart =
    stock.mentioned.length === 0
      ? "no out-of-stock product named"
      : `${stock.mentioned.join(", ")} ${stock.violations.length ? "not disclosed" : "disclosed as out of stock"}`;
  const linkPart = links.total === 0 ? "none" : `${links.verified}/${links.total} verified${links.removed ? `, ${links.removed} removed` : ""}`;
  return `prices: ${priceParts.length ? priceParts.join(", ") : "none stated"} · stock: ${stockPart} · links: ${linkPart}`;
}

/** Adds the code-written search-status notice when a web search failed. */
export function addSearchNotice(text, { searches, failed, urls }) {
  if (searches > 0 && urls.length === 0) {
    return `${SEARCH_FAILED_NOTICE}\n\n${text}`;
  }
  if (failed > 0) {
    return `${partialSearchFailureNotice(failed, searches)}\n\n${text}`;
  }
  return text;
}

/**
 * Builds `ask(question) → Promise<string>`, the whole pipeline for one chat
 * request: agent run(s) under a deadline, then the output guards. Every
 * collaborator is injected so the pipeline runs offline in tests.
 *
 * - URL guard: unverified links are always removed (no retry needed).
 * - Price or stock problem → one retry run with an instruction that names
 *   the problem and lists the verified store amounts.
 * - Still an unbacked amount (or the retry wrote nothing) → a summary written
 *   in code from the store-tool results, or a fixed reply when there are none.
 * - Still an undisclosed out-of-stock product → a code-written correction line
 *   is appended for each one.
 * - Web search ran but the answer cites none of its links → the retrieved
 *   links are listed; a failed search is disclosed at the top.
 *
 * @param deps.runAgent    ({ messages, trace, signal }) → messages of one agent run
 * @param deps.logger      trace logger (see utils/logger.js)
 * @param deps.deadlineMs  overall time limit for one request
 * @param deps.products    catalogue the stock guard reads out-of-stock products from
 */
export function createAdvisor({
  runAgent,
  logger,
  deadlineMs,
  products = starterProducts,
  maxToolCalls = LIMITS.MAX_TOOL_CALLS_PER_REQUEST,
  maxSearches = LIMITS.MAX_SEARCHES_PER_REQUEST,
  createId = createRequestId,
  now,
}) {
  const outOfStock = outOfStockTerms(products);

  function fallback(evidence, reason, id) {
    if (evidence.storeResults.length === 0) {
      logger.guard(id, `${reason} → no store result to fall back on, returning the couldn't-verify reply`);
      return unverifiedResponse();
    }
    logger.guard(id, `${reason} → returning the summary built from the store tool results`);
    return verifiedSummary(evidence.storeResults, evidence.search.urls);
  }

  function finalise(review, evidence, id) {
    let text = review.text;
    for (const name of review.stock.violations) {
      logger.guard(id, `${name} still named without an out-of-stock note → appended a correction`);
      text = `${text}\n\n${stockCorrection(name)}`;
    }
    if (review.links.verified === 0 && evidence.search.urls.length > 0) {
      logger.guard(id, `answer cites no retrieved link → listed ${plural(evidence.search.urls.length, "retrieved URL")}`);
      text = `${text}\n\n${sourcesList(evidence.search.urls)}`;
    }
    return text;
  }

  async function answer(question, trace, signal) {
    const run = async (notice) => {
      const messages = await runAgent({ messages: buildQuestionMessages(question, { notice }), trace, signal });
      return { messages, evidence: collectEvidence(messages) };
    };

    let { messages, evidence } = await run();
    const draft = finalAnswerText(messages);
    if (!draft) {
      throw new EmptyAnswerError();
    }

    let review = reviewAnswer(draft, evidence, outOfStock);
    if (review.prices.unbacked.length > 0 || review.stock.violations.length > 0) {
      logger.guard(trace.id, `${describeProblems(review)} → retrying once with a firmer instruction`);
      const notice = buildRetryNotice({
        unbacked: review.prices.unbacked.map(({ text }) => text),
        verified: review.backed.labels,
        undisclosed: review.stock.violations,
      });
      const retry = await run(notice);
      evidence = mergeEvidence(evidence, retry.evidence);
      const retryText = finalAnswerText(retry.messages);
      review = retryText ? reviewAnswer(retryText, evidence, outOfStock) : null;
    }

    let text;
    if (!review) {
      text = fallback(evidence, "the retry returned no answer", trace.id);
    } else if (review.prices.unbacked.length > 0) {
      text = fallback(evidence, `still unbacked: ${quoted(review.prices.unbacked)}`, trace.id);
    } else {
      logger.guard(trace.id, describeReview(review));
      text = finalise(review, evidence, trace.id);
    }

    const { search } = evidence;
    if (search.searches > 0 && !hasComparisonIntent(question)) {
      logger.guard(trace.id, "web search used for a store-only question");
    }
    if (search.searches > 0 && (search.urls.length === 0 || search.failed > 0)) {
      logger.guard(trace.id, `search failure disclosed (${search.failed}/${plural(search.searches, "search", "searches")} failed)`);
    }
    return addSearchNotice(text, search);
  }

  return async function ask(question) {
    const id = createId();
    logger.agent(id, `question: "${oneLine(question, 80)}"`);

    const trace = createTrace({ id, logger, maxToolCalls, maxSearches, ...(now && { now }) });
    try {
      const text = await withDeadline((signal) => answer(question, trace, signal), deadlineMs);
      const searches = trace.searches ? ` (${plural(trace.searches, "web search", "web searches")})` : "";
      logger.agent(
        id,
        `done in ${formatSeconds(trace.now() - trace.startedAt)} · ` +
          `${plural(trace.toolCalls, "tool call")}${searches}` +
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
