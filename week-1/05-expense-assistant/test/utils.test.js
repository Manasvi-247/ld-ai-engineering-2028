import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { AIMessage } from "@langchain/core/messages";
import { DeadlineExceededError, withDeadline } from "../src/utils/deadline.js";
import { extractText } from "../src/utils/extractText.js";
import { createLogger, createRequestId, formatMs, formatSeconds, oneLine, plural } from "../src/utils/logger.js";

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
    logger.tool("ab12", "get_total_expenses");
    logger.guard("ab12", "retrying");
    logger.write("ab12", "confirm");
    logger.error("ab12", "failed");
    assert.deepEqual(lines, [
      "[agent] ab12 step 1",
      "[tool]  ab12 get_total_expenses",
      "[guard] ab12 retrying",
      "[write] ab12 confirm",
      "ERR [error] ab12 failed",
    ]);
  });

  it("creates 4-character hex request ids", () => {
    assert.match(createRequestId(), /^[0-9a-f]{4}$/);
  });

  it("formats durations", () => {
    assert.equal(formatSeconds(1430), "1.4s");
    assert.equal(formatMs(0.3), "<1ms");
    assert.equal(formatMs(1), "1ms");
    assert.equal(formatMs(2.6), "3ms");
  });

  it("collapses text onto one short line", () => {
    assert.equal(oneLine("a\n  b\tc"), "a b c");
    assert.equal(oneLine("abcdef", 4), "abc…");
  });

  it("uses the singular for exactly one", () => {
    assert.equal(plural(0, "tool call"), "0 tool calls");
    assert.equal(plural(1, "tool call"), "1 tool call");
    assert.equal(plural(2, "model call"), "2 model calls");
    assert.equal(plural(1, "amount"), "1 amount");
    assert.equal(plural(4, "amount"), "4 amounts");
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
