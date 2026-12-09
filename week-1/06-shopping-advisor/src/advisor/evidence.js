import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { SEARCH_TOOL_NAME } from "../tools/searchTool.js";
import { STORE_TOOL_NAMES } from "../tools/toolNames.js";
import { extractText } from "../utils/extractText.js";

/**
 * Reads what the tools actually returned during an agent run. This is the
 * single source of truth for the guards: which store figures were returned
 * and which web pages were retrieved in this request.
 */

function messageText(content) {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : part?.text ?? "")).join("");
  }
  return "";
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isHttpUrl(value) {
  if (typeof value !== "string") {
    return false;
  }
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Classifies one web search tool message:
 * - "results": the search returned at least one result (`urls` lists them)
 * - "failed":  Tavily returned an error or nothing, or the tool itself failed
 * - "blocked": the per-request budget refused the call (no API call made)
 */
export function classifySearchMessage(message) {
  if (message?.artifact?.toolBlocked) {
    return { kind: "blocked", urls: [], error: null };
  }
  const body = parseJson(messageText(message?.content));
  if (Array.isArray(body?.results) && body.results.length > 0) {
    return { kind: "results", urls: body.results.map((result) => result?.url).filter(isHttpUrl), error: null };
  }
  const error = typeof body?.error === "string" ? body.error : "no usable results";
  return { kind: "failed", urls: [], error };
}

/** The parsed JSON output of a successful store tool call, or null. */
function parseStoreResult(message) {
  if (message.status === "error") {
    return null;
  }
  const output = parseJson(messageText(message.content));
  return output && typeof output === "object" && !("error" in output) ? output : null;
}

/**
 * Summarises the tool use in one run's messages:
 * - `storeResults`: successful custom-tool results as `{ name, output }`
 *   (a not-found or ambiguous lookup counts: it is a real answer from the store)
 * - `search`: how many web searches ran, failed or were blocked, and the
 *   unique result URLs in the order they were retrieved
 */
export function collectEvidence(messages) {
  const storeResults = [];
  const search = { searches: 0, failed: 0, blocked: 0, urls: [] };

  for (const message of messages ?? []) {
    if (!ToolMessage.isInstance(message)) {
      continue;
    }
    if (STORE_TOOL_NAMES.includes(message.name)) {
      const output = parseStoreResult(message);
      if (output) {
        storeResults.push({ name: message.name, output });
      }
    } else if (message.name === SEARCH_TOOL_NAME) {
      const { kind, urls } = classifySearchMessage(message);
      if (kind === "blocked") {
        search.blocked += 1;
        continue;
      }
      search.searches += 1;
      search.failed += kind === "failed" ? 1 : 0;
      search.urls.push(...urls.filter((url) => !search.urls.includes(url)));
    }
  }
  return { storeResults, search };
}

/** Evidence of several runs in the same request. */
export function mergeEvidence(a, b) {
  return {
    storeResults: [...a.storeResults, ...b.storeResults],
    search: {
      searches: a.search.searches + b.search.searches,
      failed: a.search.failed + b.search.failed,
      blocked: a.search.blocked + b.search.blocked,
      urls: [...a.search.urls, ...b.search.urls.filter((url) => !a.search.urls.includes(url))],
    },
  };
}

/**
 * Text of the agent's final answer: the last message, when it is an AI message
 * without pending tool calls. Tool messages and tool-call requests are never
 * returned, so intermediate steps cannot leak to the client.
 */
export function finalAnswerText(messages) {
  const last = messages?.at(-1);
  if (!AIMessage.isInstance(last) || last.tool_calls?.length) {
    return "";
  }
  return extractText(last);
}
