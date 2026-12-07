import universityInformation from "../data/universityInformation.js";
import { TOPIC_ALIASES } from "./topicAliases.js";

/**
 * Plain JavaScript lookup over the university records. No AI involved: the
 * same topic always gives the same result, and changing the starter data
 * changes the answer without touching the model.
 */

/**
 * Normalises a topic for matching: lower case, and every run of characters
 * that is not a letter, digit or "%" becomes one space. "  End-Term  EXAMS "
 * and "end term exams" both become "end term exams".
 */
export function normaliseTopic(value) {
  return value.toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
}

/**
 * Builds a Map from every normalised key (topic name or alias) to its record.
 * Topic names are added first, so an exact topic match always wins over an
 * alias. Throws on data mistakes (an alias for a topic that does not exist,
 * or one alias pointing at two topics) so they fail at startup, not silently.
 */
export function buildTopicIndex(records, aliases) {
  const index = new Map();
  for (const { topic, information } of records) {
    index.set(normaliseTopic(topic), { topic, information, matchedBy: "topic" });
  }

  for (const [topic, words] of Object.entries(aliases)) {
    const record = index.get(normaliseTopic(topic));
    if (!record || record.matchedBy !== "topic") {
      throw new Error(`Alias list refers to unknown topic "${topic}".`);
    }
    for (const word of words) {
      const key = normaliseTopic(word);
      const existing = index.get(key);
      if (existing && existing.topic !== record.topic) {
        throw new Error(`Alias "${word}" is ambiguous: "${existing.topic}" and "${record.topic}".`);
      }
      if (!existing) {
        index.set(key, { ...record, matchedBy: "alias" });
      }
    }
  }
  return index;
}

/**
 * Creates a lookup function over the given records and aliases.
 *
 * @returns (topic: string) =>
 *   { found: true, topic, information, matchedBy: "topic" | "alias", requestedTopic }
 *   | { found: false, requestedTopic, availableTopics }
 */
export function createLookup({ records = universityInformation, aliases = TOPIC_ALIASES } = {}) {
  const index = buildTopicIndex(records, aliases);
  const availableTopics = Object.freeze(records.map(({ topic }) => topic));

  function lookup(topic) {
    if (typeof topic !== "string") {
      throw new TypeError("topic must be a string.");
    }
    const requestedTopic = topic.trim();
    const match = index.get(normaliseTopic(topic));
    if (!match) {
      return { found: false, requestedTopic, availableTopics: [...availableTopics] };
    }
    return { found: true, topic: match.topic, information: match.information, matchedBy: match.matchedBy, requestedTopic };
  }

  return Object.assign(lookup, { availableTopics });
}

/** Lookup over the starter data, built once when the module loads. */
export const lookupUniversityInformation = createLookup();

/** Topic names only (never their content), for the system prompt and fallback messages. */
export const TOPIC_NAMES = lookupUniversityInformation.availableTopics;
