import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage } from "@langchain/core/messages";
import { DeadlineExceededError, withDeadline } from "../src/utils/deadline.js";
import { extractText } from "../src/utils/extractText.js";
import { createLogger, createRequestId, formatSeconds, oneLine } from "../src/utils/logger.js";
import { createTtlCache } from "../src/utils/ttlCache.js";

describe("createTtlCache", () => {
  function cacheAt(start = 0, options = {}) {
    let time = start;
    const cache = createTtlCache({ ttlMs: 1000, maxEntries: 3, now: () => time, ...options });
    return { cache, advance: (ms) => (time += ms) };
  }

  it("returns a stored value until it expires", () => {
    const { cache, advance } = cacheAt();
    cache.set("a", "value");
    advance(999);
    assert.equal(cache.get("a"), "value");
    advance(1);
    assert.equal(cache.get("a"), undefined);
    assert.equal(cache.size, 0);
  });

  it("evicts the least recently used entry when full", () => {
    const { cache } = cacheAt();
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    cache.get("a");
    cache.set("d", 4);
    assert.equal(cache.size, 3);
    assert.equal(cache.get("b"), undefined);
    assert.equal(cache.get("a"), 1);
  });

  it("stores nothing when the TTL is zero", () => {
    const { cache } = cacheAt(0, { ttlMs: 0 });
    cache.set("a", 1);
    assert.equal(cache.get("a"), undefined);
  });
});

describe("withDeadline", () => {
  it("resolves with the task result when it finishes in time", async () => {
    assert.equal(await withDeadline(async () => "ok", 100), "ok");
  });

  it("rejects and aborts the signal when the deadline passes", async () => {
    let signal;
    const task = (s) => {
      signal = s;
      return new Promise(() => {});
    };
    await assert.rejects(withDeadline(task, 10), DeadlineExceededError);
    assert.equal(signal.aborted, true);
  });

  it("passes task errors through", async () => {
    await assert.rejects(withDeadline(async () => { throw new Error("boom"); }, 100), /boom/);
  });
});

describe("logger", () => {
  it("aligns tags and prefixes the request id", () => {
    const lines = [];
    const logger = createLogger({ info: (line) => lines.push(line), error: (line) => lines.push(`ERR ${line}`) });
    logger.agent("ab12", "step 1");
    logger.tool("ab12", "tavily_search");
    logger.error("ab12", "failed");
    assert.deepEqual(lines, ["[agent] ab12 step 1", "[tool]  ab12 tavily_search", "ERR [error] ab12 failed"]);
  });

  it("creates 4-character hex request ids", () => {
    assert.match(createRequestId(), /^[0-9a-f]{4}$/);
  });

  it("formats durations and collapses text onto one short line", () => {
    assert.equal(formatSeconds(1430), "1.4s");
    assert.equal(oneLine("a\n  b\tc"), "a b c");
    assert.equal(oneLine("abcdef", 4), "abc…");
  });
});

describe("extractText", () => {
  it("reads string and array content and trims it", () => {
    assert.equal(extractText(new AIMessage("  hi  ")), "hi");
    assert.equal(extractText(new AIMessage({ content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] })), "ab");
  });

  it("returns an empty string for missing or malformed values", () => {
    assert.equal(extractText(undefined), "");
    assert.equal(extractText({ text: 42 }), "");
  });
});
