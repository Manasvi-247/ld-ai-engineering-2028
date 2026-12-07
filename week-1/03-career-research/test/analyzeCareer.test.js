import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { addEvidenceNotice, appendRetrievedSources, profileCacheKey } from "../src/research/analyzeCareer.js";
import { RETRIEVED_SOURCES_NOTE, SEARCH_FAILED_NOTICE } from "../src/research/disclosures.js";
import { validProfile } from "./helpers.js";

describe("profileCacheKey", () => {
  it("ignores case and skill order", () => {
    const a = profileCacheKey(validProfile());
    const b = profileCacheKey(validProfile({ targetRole: "BACKEND developer", location: "india", currentSkills: ["mongodb", "EXPRESS", "node.js", "javascript"] }));
    assert.equal(a, b);
  });

  for (const [field, value] of [["targetRole", "Frontend Developer"], ["experienceLevel", "Junior"], ["location", "Germany"], ["currentSkills", ["React"]], ["weeksAvailable", 8]]) {
    it(`changes when ${field} changes`, () => {
      assert.notEqual(profileCacheKey(validProfile()), profileCacheKey(validProfile({ [field]: value })));
    });
  }
});

describe("addEvidenceNotice", () => {
  it("leaves a fully grounded answer unchanged", () => {
    assert.equal(addEvidenceNotice("text", { searches: 2, failedSearches: 0, urls: ["https://a.example.com"] }), "text");
  });

  it("prepends the search-failed notice when no URL was retrieved", () => {
    assert.equal(addEvidenceNotice("text", { searches: 1, failedSearches: 1, urls: [] }), `${SEARCH_FAILED_NOTICE}\n\ntext`);
  });

  it("prepends a partial-failure notice when some searches failed", () => {
    const result = addEvidenceNotice("text", { searches: 2, failedSearches: 1, urls: ["https://a.example.com"] });
    assert.match(result, /^> \*\*Search status:\*\* 1 of 2 searches failed/);
  });
});

describe("appendRetrievedSources", () => {
  it("lists the retrieved URLs after a note", () => {
    assert.equal(
      appendRetrievedSources("text", ["https://a.example.com", "https://b.example.com"]),
      `text\n\n${RETRIEVED_SOURCES_NOTE}\n- https://a.example.com\n- https://b.example.com`,
    );
  });
});
