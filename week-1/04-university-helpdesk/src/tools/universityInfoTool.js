import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createLogger, formatMs, oneLine } from "../utils/logger.js";
import { lookupUniversityInformation, TOPIC_NAMES } from "./lookup.js";

/** Name the model uses to call the tool (the JavaScript variable name is separate). */
export const TOOL_NAME = "get_university_information";

/** Request id shown in the log when the tool is invoked directly, outside an agent run. */
export const DIRECT_CALL_ID = "direct";

const TOOL_DESCRIPTION =
  "Looks up the university's official record for one topic (rules, deadlines, opening hours, " +
  "penalties, eligibility). Use it before stating anything university-specific. " +
  `Known topics: ${TOPIC_NAMES.join(", ")}. Call it once per topic; for a question about ` +
  "several topics, call it several times. Returns the matching record, or found: false with the " +
  "list of available topics when the university has no record for that topic.";

const NOT_FOUND_MESSAGE =
  "The university records have no information on this topic. Do not guess; tell the student it is not available.";

export const toolSchema = z.object({
  topic: z
    .string()
    .describe(
      `A short university topic name, for example "library" or "fees". Prefer one of: ${TOPIC_NAMES.join(", ")}.`,
    ),
});

/** `{topic:"library"}`: the arguments on one short log line. */
export function formatArgs(args) {
  const parts = Object.entries(args ?? {}).map(([key, value]) => `${key}:${JSON.stringify(value)}`);
  return oneLine(`{${parts.join(",")}}`, 100);
}

/** Short outcome for the log, e.g. `found: examination (alias "exams")` or `not found`. */
export function describeLookup(result) {
  if (!result.found) {
    return "not found";
  }
  return result.matchedBy === "alias"
    ? `found: ${result.topic} (alias "${oneLine(result.requestedTopic, 40)}")`
    : `found: ${result.topic}`;
}

/** The JSON text the model receives. Only the record itself, never other topics' content. */
export function toToolOutput(result) {
  if (!result.found) {
    return JSON.stringify({
      found: false,
      requestedTopic: result.requestedTopic,
      message: NOT_FOUND_MESSAGE,
      availableTopics: result.availableTopics,
    });
  }
  return JSON.stringify({ found: true, topic: result.topic, information: result.information });
}

/**
 * Creates the get_university_information tool.
 *
 * The callback runs on the server when the model requests the tool; zod has
 * already checked the arguments by then. It logs every real execution. Inside
 * an agent run it uses the per-request trace from the run context (request id
 * and logger); called directly with `tool.invoke(...)` it falls back to its own
 * logger. The lookup is read-only, so the starter data is never changed.
 */
export function createUniversityInfoTool({
  lookup = lookupUniversityInformation,
  logger = createLogger(),
  now = performance.now.bind(performance),
} = {}) {
  return tool(
    async ({ topic }, config) => {
      const trace = config?.context?.trace;
      const started = now();
      const result = lookup(topic);
      const elapsed = formatMs(now() - started);
      (trace?.logger ?? logger).tool(
        trace?.id ?? DIRECT_CALL_ID,
        `${TOOL_NAME} ${formatArgs({ topic })} → ${describeLookup(result)} (${elapsed})`,
      );
      return toToolOutput(result);
    },
    {
      name: TOOL_NAME,
      description: TOOL_DESCRIPTION,
      schema: toolSchema,
    },
  );
}
