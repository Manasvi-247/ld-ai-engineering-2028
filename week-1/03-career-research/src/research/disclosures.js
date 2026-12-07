/**
 * Fixed, code-written disclosures. They do not depend on the model, so the
 * client is always told when evidence is missing or incomplete.
 */

export const SEARCH_FAILED_NOTICE =
  "> **Search status:** live web search failed or returned no results for this request, " +
  "so nothing below is backed by retrieved sources. Treat it as general guidance and check it " +
  "against current job postings before relying on it.";

export function partialSearchFailureNotice(failed, total) {
  return `> **Search status:** ${failed} of ${total} searches failed. The findings below rely on the remaining results only.`;
}

export const RETRIEVED_SOURCES_NOTE =
  "_The answer above did not cite any verifiable link, so these are the search results actually retrieved for this analysis:_";

/**
 * Response when the agent made no search even after a retry. No market
 * analysis or roadmap is returned, because it would not be grounded.
 */
export function noEvidenceResponse({ targetRole, experienceLevel, location, weeksAvailable }) {
  return [
    "## No live market evidence was gathered",
    "",
    "The research agent did not run a web search for this request, even after a retry. " +
      "To avoid presenting unsupported claims, no market analysis, skill-gap list or roadmap is returned.",
    "",
    `Requested profile: ${targetRole} · ${experienceLevel} · ${location} · ${weeksAvailable}-week plan.`,
    "",
    "Please try again in a moment.",
  ].join("\n");
}
