import { createTrace } from "../agent/middleware.js";
import { LIMITS } from "../limits.js";
import { buildResearchMessages, buildRevisionMessages } from "../prompts/careerPrompt.js";
import { withDeadline } from "../utils/deadline.js";
import { extractText } from "../utils/extractText.js";
import { createRequestId, formatSeconds, oneLine } from "../utils/logger.js";
import {
  noEvidenceResponse,
  partialSearchFailureNotice,
  RETRIEVED_SOURCES_NOTE,
  SEARCH_FAILED_NOTICE,
} from "./disclosures.js";
import { finalAnswerText, summariseEvidence } from "./evidence.js";
import { checkStructure } from "./structureCheck.js";
import { stripUnverifiedUrls } from "./urlGuard.js";

/** Raised when the agent finishes without any answer text. */
export class EmptyAnswerError extends Error {
  constructor() {
    super("The agent returned an empty answer.");
    this.name = "EmptyAnswerError";
  }
}

/**
 * Cache key for a validated profile. Text is compared case-insensitively and
 * skills in any order, so trivially different requests share one entry.
 */
export function profileCacheKey({ targetRole, experienceLevel, location, currentSkills, weeksAvailable }) {
  return JSON.stringify([
    targetRole.toLowerCase(),
    experienceLevel.toLowerCase(),
    location.toLowerCase(),
    currentSkills.map((skill) => skill.toLowerCase()).sort(),
    weeksAvailable,
  ]);
}

function describeProfile({ targetRole, experienceLevel, location, weeksAvailable }) {
  return [targetRole, experienceLevel, location, `${weeksAvailable} wk`].map((part) => oneLine(part, 40)).join(" · ");
}

/** Adds the code-written search-status notice when evidence is missing or partial. */
export function addEvidenceNotice(text, { searches, failedSearches, urls }) {
  if (urls.length === 0) {
    return `${SEARCH_FAILED_NOTICE}\n\n${text}`;
  }
  if (failedSearches > 0) {
    return `${partialSearchFailureNotice(failedSearches, searches)}\n\n${text}`;
  }
  return text;
}

/** Lists the retrieved URLs when the answer itself cites none that could be verified. */
export function appendRetrievedSources(text, urls) {
  return `${text}\n\n${RETRIEVED_SOURCES_NOTE}\n${urls.map((url) => `- ${url}`).join("\n")}`;
}

/**
 * Builds `analyze(profile) → Promise<string>`, the whole research pipeline for
 * one request: cache lookup, agent run(s) under a deadline, then the output
 * guards. Every collaborator is injected so the pipeline runs offline in tests.
 *
 * @param deps.runAgent      ({ messages, trace, signal }) → messages of one agent run
 * @param deps.reviseAnswer  (messages, { signal }) → AIMessage; one tool-free format fix
 * @param deps.logger        trace logger (see utils/logger.js)
 * @param deps.cache         { get, set } or undefined to disable caching
 * @param deps.deadlineMs    overall time limit for one request
 */
export function createCareerAnalyzer({
  runAgent,
  reviseAnswer,
  logger,
  cache,
  deadlineMs,
  maxSearches = LIMITS.MAX_SEARCHES_PER_REQUEST,
  createId = createRequestId,
  currentYear = () => new Date().getFullYear(),
  now,
}) {
  async function research(profile, trace, signal) {
    const year = currentYear();
    let messages = await runAgent({ messages: buildResearchMessages(profile, { year }), trace, signal });
    let evidence = summariseEvidence(messages);

    if (evidence.searches === 0) {
      logger.guard(trace.id, "no search was made → retrying once with a firmer instruction");
      messages = await runAgent({
        messages: buildResearchMessages(profile, { year, requireSearch: true }),
        trace,
        signal,
      });
      evidence = summariseEvidence(messages);
      if (evidence.searches === 0) {
        logger.guard(trace.id, "still no search → returning a no-evidence disclosure instead of an ungrounded answer");
        return { text: noEvidenceResponse(profile), cacheable: false };
      }
    }

    const draft = finalAnswerText(messages);
    if (!draft) {
      throw new EmptyAnswerError();
    }

    const answer = await ensureStructure(draft, profile.weeksAvailable, evidence, trace, signal);
    return {
      text: applyOutputGuards(answer, evidence, profile.weeksAvailable, trace.id),
      // Only fully grounded answers are cached; failures should be retried live.
      cacheable: evidence.urls.length > 0 && evidence.failedSearches === 0,
    };
  }

  /** One tool-free revision when sections or weeks are missing; keeps the better of the two answers. */
  async function ensureStructure(draft, weeks, evidence, trace, signal) {
    const first = checkStructure(draft, weeks);
    if (first.ok) {
      return draft;
    }

    logger.guard(trace.id, `structure: ${first.problems.join("; ")} → revising once`);
    try {
      trace.modelCalls += 1;
      const step = trace.modelCalls;
      logger.agent(trace.id, `step ${step} · revising format (no tools)…`);
      const started = trace.now();
      const messages = buildRevisionMessages({ draft, problems: first.problems, weeks, sourceUrls: evidence.urls });
      const revised = extractText(await reviseAnswer(messages, { signal }));
      logger.agent(trace.id, `step ${step} · revision written (${formatSeconds(trace.now() - started)})`);
      const second = revised ? checkStructure(revised, weeks) : null;
      if (second && second.problems.length < first.problems.length) {
        logger.guard(trace.id, second.ok ? "structure fixed by revision" : `revision still has: ${second.problems.join("; ")}`);
        return revised;
      }
      logger.guard(trace.id, "revision did not improve the structure → returning the first answer");
    } catch (error) {
      if (signal.aborted) {
        throw error;
      }
      const reason = oneLine(error?.message ?? "unknown error", 80);
      logger.guard(trace.id, `revision failed (${reason}) → returning the first answer`);
    }
    return draft;
  }

  /** Strips unverified links, lists retrieved sources if none survive, adds the search notice. */
  function applyOutputGuards(answer, evidence, weeks, id) {
    const links = stripUnverifiedUrls(answer, evidence.urls);
    let text = links.text;
    const listSources = links.verified === 0 && evidence.urls.length > 0;
    if (listSources) {
      text = appendRetrievedSources(text, evidence.urls);
    }

    const structure = checkStructure(text, weeks);
    const summary = [
      `${links.verified}/${links.total} URLs verified${links.removed ? ` · ${links.removed} unverified removed` : ""}`,
      structure.missingSections.length ? `missing: ${structure.missingSections.join(", ")}` : "sections OK",
      `${structure.weeksFound} weeks ${structure.weeksOk ? "OK" : `(expected ${weeks})`}`,
    ];
    if (listSources) {
      summary.push(`listed ${evidence.urls.length} retrieved URLs`);
    }
    if (evidence.urls.length === 0 || evidence.failedSearches > 0) {
      summary.push(`search failure disclosed (${evidence.failedSearches}/${evidence.searches} failed)`);
    }
    logger.guard(id, summary.join(" · "));
    return addEvidenceNotice(text, evidence);
  }

  return async function analyze(profile) {
    const id = createId();
    const key = profileCacheKey(profile);
    logger.agent(id, describeProfile(profile));

    const cached = cache?.get(key);
    if (cached !== undefined) {
      logger.cache(id, "hit · served from memory, no model or search calls");
      return cached;
    }

    const trace = createTrace({ id, logger, maxSearches, ...(now && { now }) });
    try {
      const { text, cacheable } = await withDeadline((signal) => research(profile, trace, signal), deadlineMs);
      if (cacheable) {
        cache?.set(key, text);
      }
      logger.agent(
        id,
        `done in ${formatSeconds(trace.now() - trace.startedAt)} · ` +
          `${trace.searches} ${trace.searches === 1 ? "search" : "searches"}` +
          `${trace.blockedSearches ? ` (+${trace.blockedSearches} blocked)` : ""} · ` +
          `${trace.modelCalls} ${trace.modelCalls === 1 ? "model call" : "model calls"}`,
      );
      return text;
    } catch (error) {
      const elapsed = formatSeconds(trace.now() - trace.startedAt);
      logger.error(id, `analysis failed after ${elapsed}: ${oneLine(error?.message ?? "unknown error", 160)}`);
      throw error;
    }
  };
}
