import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { createLogger } from "../src/utils/logger.js";

/** A valid request body reused across tests. */
export function validBody(overrides = {}) {
  return {
    targetRole: "Backend Developer",
    currentSkills: ["JavaScript", "Node.js", "Express", "MongoDB"],
    experienceLevel: "Fresher",
    location: "India",
    ...overrides,
  };
}

/** A validated profile, as validateCareerRequest returns it. */
export function validProfile(overrides = {}) {
  return { ...validBody(), weeksAvailable: 4, ...overrides };
}

export const SOURCE_URLS = Object.freeze([
  "https://jobs.example.com/backend-developer-fresher",
  "https://careers.example.org/node-backend-roles",
]);

let toolCallCounter = 0;

/** AI message asking for one search per query. */
export function searchRequest(...queries) {
  return new AIMessage({
    content: "",
    tool_calls: queries.map((query) => ({
      id: `call_${(toolCallCounter += 1)}`,
      name: "tavily_search",
      args: { query },
    })),
  });
}

/** Tool message shaped like TavilySearch's successful output. */
export function searchResults(urls, toolCallId = `call_${(toolCallCounter += 1)}`) {
  return new ToolMessage({
    tool_call_id: toolCallId,
    name: "tavily_search",
    content: JSON.stringify({
      query: "backend developer fresher job requirements India",
      results: urls.map((url, index) => ({ url, title: `Result ${index + 1}`, content: "Node.js, SQL, Docker", score: 0.8 })),
    }),
  });
}

/** Tool message shaped like TavilySearch's output when the API call fails. */
export function searchFailure(error = "Search service returned HTTP 401.", toolCallId = `call_${(toolCallCounter += 1)}`) {
  return new ToolMessage({ tool_call_id: toolCallId, name: "tavily_search", content: JSON.stringify({ error }) });
}

/** A well-formed answer with every section and `weeks` roadmap weeks. */
export function wellFormedAnswer({ weeks = 4, urls = SOURCE_URLS, extra = "" } = {}) {
  const weekHeadings = Array.from({ length: weeks }, (_, i) => `### Week ${i + 1}\n- Task for week ${i + 1}`);
  return [
    "## Market requirements (observed in sources)",
    `- Node.js and SQL appear in several sources (${urls.join(", ")}).`,
    "## Your existing strengths",
    "- JavaScript and Node.js match the postings.",
    "## Skill gaps and priorities",
    "- High: SQL. Observed in sources.",
    `## Learning roadmap (${weeks} weeks)`,
    ...weekHeadings,
    "## Project recommendations",
    "- Build a REST API with PostgreSQL.",
    "## Sources",
    ...urls.map((url) => `- ${url}`),
    extra,
  ].join("\n").trim();
}

/** Messages of a typical successful run: one search, then the final answer. */
export function groundedRun(answer = wellFormedAnswer(), urls = SOURCE_URLS) {
  const request = searchRequest("backend developer fresher job requirements India 2026");
  return [
    new HumanMessage("profile"),
    request,
    searchResults(urls, request.tool_calls[0].id),
    new AIMessage(answer),
  ];
}

/** Messages of a run where the model answered without searching. */
export function unsearchedRun(answer = wellFormedAnswer()) {
  return [new HumanMessage("profile"), new AIMessage(answer)];
}

/** Logger that records lines instead of printing them. */
export function captureLogger() {
  const lines = [];
  const logger = createLogger({ info: (line) => lines.push(line), error: (line) => lines.push(line) });
  return { logger, lines };
}
