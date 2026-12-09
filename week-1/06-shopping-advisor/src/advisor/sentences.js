import { extractUrls, normaliseUrl } from "./urlGuard.js";

/**
 * Sentence helpers shared by the price and stock guards. Both rules are
 * "per sentence": an external price must share a sentence with its source
 * link, and an out-of-stock product must share a sentence with the words
 * that say so.
 */

/**
 * A sentence ends at ".", "!" or "?" followed by whitespace, or at a line
 * break (so each list item is its own sentence). A full stop after common
 * abbreviations ("Rs. 55,000", "vs. online") does not end a sentence.
 */
const SENTENCE_BREAK = /(?<=[.!?])(?<!\b(?:Rs|rs|vs|approx|e\.g|i\.e|No|no)\.)[ \t]+|\s*\n\s*/;

/** Splits text into trimmed, non-empty sentences. */
export function splitSentences(text) {
  return text
    .split(SENTENCE_BREAK)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/** Markdown links keep their label; bare URLs are dropped. */
const LINK_PATTERN = /\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>()[\]"'`]+/g;

/**
 * The sentence without its URLs, so digits and words inside a link ("/2024/",
 * "dell.com") are not read as amounts or product mentions.
 */
export function withoutUrls(sentence) {
  return sentence.replace(LINK_PATTERN, (match, label) => label ?? " ");
}

/** True when the sentence contains at least one of the allowed URLs (a Set of normalised URLs). */
export function citesAllowedUrl(sentence, allowed) {
  return extractUrls(sentence).some((url) => allowed.has(normaliseUrl(url)));
}
