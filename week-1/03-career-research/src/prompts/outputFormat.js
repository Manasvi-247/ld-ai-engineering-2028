/**
 * Required answer structure, shared by the prompts (which ask for it) and the
 * structure check (which verifies it), so the two cannot drift apart.
 */

export const SECTIONS = Object.freeze({
  market: "Market requirements (observed in sources)",
  strengths: "Your existing strengths",
  gaps: "Skill gaps and priorities",
  roadmap: "Learning roadmap",
  projects: "Project recommendations",
  sources: "Sources",
});

/** Longer plans group weeks so the roadmap stays readable. */
export const MAX_ROADMAP_HEADINGS = 12;

export function roadmapHeading(weeks) {
  return `${SECTIONS.roadmap} (${weeks} ${weeks === 1 ? "week" : "weeks"})`;
}

function weekHeadingRule(weeks) {
  if (weeks <= MAX_ROADMAP_HEADINGS) {
    return `Exactly ${weeks} sub-heading${weeks === 1 ? "" : "s"}, "### Week 1" to "### Week ${weeks}", one per week, each with a focus, 2-4 concrete tasks and a checkpoint. Do not add weeks beyond Week ${weeks}.`;
  }
  return `Group consecutive weeks as "### Weeks a-b" (at most ${MAX_ROADMAP_HEADINGS} sub-headings) so that weeks 1 to ${weeks} are each covered exactly once. Each group has a focus, concrete tasks and a checkpoint.`;
}

/** Output format instructions for a plan of `weeks` weeks. */
export function renderOutputFormat(weeks) {
  return `Write in Markdown using exactly these six "##" headings, in this order:

## ${SECTIONS.market}
Requirements seen in the search results. For each, name the skill or requirement, say whether it appeared in several sources or only one, and cite the source URL(s). Mention whether sources match the student's location. If evidence is insufficient or search failed, say so here and make no market claims.

## ${SECTIONS.strengths}
Which of the student's current skills match the observed requirements. If the student listed no skills, say they are starting fresh.

## ${SECTIONS.gaps}
Missing skills ordered by priority (High, Medium, Low), each with a one-line reason linked to the evidence. Label each line "Observed in sources" or "Recommendation".

## ${roadmapHeading(weeks)}
${weekHeadingRule(weeks)}

## ${SECTIONS.projects}
Two or three portfolio projects that close the highest-priority gaps, sized for the student's experience level.

## ${SECTIONS.sources}
A bullet list of the URLs you relied on, copied exactly from the search results. If no search succeeded, write "No sources retrieved."`;
}
