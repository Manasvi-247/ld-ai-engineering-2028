import { AIMessage, ToolMessage } from "@langchain/core/messages";
import { SEARCH_TOOL_NAME } from "../tools/searchTool.js";
import { extractText } from "../utils/extractText.js";

/**
 * Reads what the search tool actually returned during an agent run. These
 * functions are the single source of truth for "which URLs were retrieved",
 * which the URL guard later uses to verify every link in the answer.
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
 * Classifies one search tool message:
 * - "results": the search returned at least one result (`urls` lists them)
 * - "failed":  Tavily returned an error or nothing, or the tool itself failed
 * - "blocked": the per-request search budget refused the call (no API call made)
 */
export function classifySearchMessage(message) {
  if (message?.artifact?.searchBlocked) {
    return { kind: "blocked", urls: [], error: null };
  }

  const body = parseJson(messageText(message?.content));
  if (Array.isArray(body?.results) && body.results.length > 0) {
    const urls = body.results.map((result) => result?.url).filter(isHttpUrl);
    return { kind: "results", urls, error: null };
  }

  const error = typeof body?.error === "string" ? body.error : "no usable results";
  return { kind: "failed", urls: [], error };
}

function isSearchMessage(message) {
  return ToolMessage.isInstance(message) && message.name === SEARCH_TOOL_NAME;
}

/**
 * Summarises every search in a run's messages: how many ran, failed or were
 * blocked, and the unique result URLs in the order they were retrieved.
 */
export function summariseEvidence(messages) {
  const summary = { searches: 0, failedSearches: 0, blockedSearches: 0, urls: [] };
  const seen = new Set();

  for (const message of messages.filter(isSearchMessage)) {
    const { kind, urls } = classifySearchMessage(message);
    if (kind === "blocked") {
      summary.blockedSearches += 1;
      continue;
    }
    summary.searches += 1;
    if (kind === "failed") {
      summary.failedSearches += 1;
    }
    for (const url of urls) {
      if (!seen.has(url)) {
        seen.add(url);
        summary.urls.push(url);
      }
    }
  }
  return summary;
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
