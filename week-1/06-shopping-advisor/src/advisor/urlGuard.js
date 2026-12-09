/**
 * Output guard for links: every URL in the final answer must be one the search
 * tool actually returned in this request. Anything else is removed, so the
 * client never receives a link the model invented or half-remembered.
 */

export const REMOVED_LINK_MARKER = "[unverified link removed]";

/** A Markdown link `[label](url)` or a bare URL. */
const LINK_PATTERN = /\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()[\]"'`]+)/g;

/** Sentence punctuation that often trails a bare URL but is not part of it. */
const TRAILING_PUNCTUATION = /[.,;:!?*_]+$/;

/**
 * Normalises a URL for comparison: lower-case scheme and host, no fragment and
 * no trailing slash. Query strings are kept because they can identify a page.
 */
export function normaliseUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return url.trim();
  }
}

function splitTrailingPunctuation(url) {
  const trailing = url.match(TRAILING_PUNCTUATION)?.[0] ?? "";
  return { url: url.slice(0, url.length - trailing.length), trailing };
}

/** Returns every URL in the text, in order, without trailing punctuation. */
export function extractUrls(text) {
  const urls = [];
  for (const match of text.matchAll(LINK_PATTERN)) {
    urls.push(match[2] ?? splitTrailingPunctuation(match[3]).url);
  }
  return urls;
}

/**
 * Removes every URL that is not in `allowedUrls`.
 * A Markdown link keeps its label (unless the label is a URL itself); the URL
 * becomes REMOVED_LINK_MARKER.
 * @returns {{ text: string, total: number, verified: number, removed: number }}
 */
export function stripUnverifiedUrls(text, allowedUrls) {
  const allowed = new Set([...allowedUrls].map(normaliseUrl));
  let total = 0;
  let removed = 0;

  const cleaned = text.replace(LINK_PATTERN, (match, label, linkUrl, bareUrl) => {
    total += 1;
    if (linkUrl !== undefined) {
      if (allowed.has(normaliseUrl(linkUrl))) {
        return match;
      }
      removed += 1;
      // A label that is itself a URL would leak the unverified link, so drop it too.
      const keepLabel = label.trim() && !/https?:\/\//i.test(label);
      return keepLabel ? `${label} ${REMOVED_LINK_MARKER}` : REMOVED_LINK_MARKER;
    }

    const { url, trailing } = splitTrailingPunctuation(bareUrl);
    if (allowed.has(normaliseUrl(url))) {
      return match;
    }
    removed += 1;
    return `${REMOVED_LINK_MARKER}${trailing}`;
  });

  return { text: cleaned, total, verified: total - removed, removed };
}
