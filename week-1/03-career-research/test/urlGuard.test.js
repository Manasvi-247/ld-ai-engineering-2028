import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractUrls, normaliseUrl, REMOVED_LINK_MARKER, stripUnverifiedUrls } from "../src/research/urlGuard.js";

const RETRIEVED = ["https://jobs.example.com/backend", "https://blog.example.org/skills?id=7"];

describe("extractUrls", () => {
  it("finds bare and Markdown URLs without trailing punctuation", () => {
    const text = "See https://a.example.com/x. Also [docs](https://b.example.com/y), and (https://c.example.com/z)!";
    assert.deepEqual(extractUrls(text), ["https://a.example.com/x", "https://b.example.com/y", "https://c.example.com/z"]);
  });

  it("returns an empty list when there are no URLs", () => {
    assert.deepEqual(extractUrls("No links here."), []);
  });
});

describe("normaliseUrl", () => {
  it("ignores host case, fragments and trailing slashes but keeps the query", () => {
    assert.equal(normaliseUrl("https://Jobs.Example.com/backend/#top"), "https://jobs.example.com/backend");
    assert.equal(normaliseUrl("https://blog.example.org/skills?id=7"), "https://blog.example.org/skills?id=7");
    assert.notEqual(normaliseUrl("https://blog.example.org/skills?id=8"), normaliseUrl(RETRIEVED[1]));
  });
});

describe("stripUnverifiedUrls", () => {
  it("keeps retrieved URLs, including small formatting differences", () => {
    const text = "- https://jobs.example.com/backend/\n- [Skills](https://BLOG.example.org/skills?id=7)";
    assert.deepEqual(stripUnverifiedUrls(text, RETRIEVED), { text, total: 2, verified: 2, removed: 0 });
  });

  it("replaces an invented bare URL and keeps the surrounding punctuation", () => {
    const result = stripUnverifiedUrls("Salaries: https://made-up.example.net/salaries.", RETRIEVED);
    assert.equal(result.text, `Salaries: ${REMOVED_LINK_MARKER}.`);
    assert.equal(result.removed, 1);
  });

  it("keeps a Markdown label but removes its unverified URL", () => {
    const result = stripUnverifiedUrls("[Report](https://made-up.example.net/r)", RETRIEVED);
    assert.equal(result.text, `Report ${REMOVED_LINK_MARKER}`);
  });

  it("drops a Markdown label that is itself a URL", () => {
    const result = stripUnverifiedUrls("[https://made-up.example.net](https://made-up.example.net)", RETRIEVED);
    assert.equal(result.text, REMOVED_LINK_MARKER);
  });

  it("rejects a retrieved host with a different path", () => {
    const result = stripUnverifiedUrls("https://jobs.example.com/frontend", RETRIEVED);
    assert.equal(result.removed, 1);
  });

  it("removes every URL when nothing was retrieved", () => {
    const result = stripUnverifiedUrls("a https://x.example.com b http://y.example.com", []);
    assert.deepEqual([result.total, result.verified, result.removed], [2, 0, 2]);
    assert.doesNotMatch(result.text, /example\.com/);
  });

  it("leaves text without URLs untouched", () => {
    assert.deepEqual(stripUnverifiedUrls("plain", RETRIEVED), { text: "plain", total: 0, verified: 0, removed: 0 });
  });
});
