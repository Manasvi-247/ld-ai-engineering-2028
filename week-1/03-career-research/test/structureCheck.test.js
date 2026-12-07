import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkStructure, roadmapSection, roadmapWeeks } from "../src/research/structureCheck.js";
import { wellFormedAnswer } from "./helpers.js";

describe("checkStructure", () => {
  it("accepts a well-formed answer", () => {
    assert.deepEqual(checkStructure(wellFormedAnswer(), 4), {
      ok: true,
      missingSections: [],
      weeksOk: true,
      weeksFound: 4,
      problems: [],
    });
  });

  it("reports each missing section", () => {
    const text = wellFormedAnswer().replace("## Project recommendations", "## Ideas").replace("## Sources", "## Links");
    const result = checkStructure(text, 4);
    assert.equal(result.ok, false);
    assert.deepEqual(result.missingSections, ["Project recommendations", "Sources"]);
  });

  it("accepts bold or differently cased headings and an omitted parenthetical", () => {
    const text = wellFormedAnswer()
      .replace("## Market requirements (observed in sources)", "**Market Requirements**")
      .replace("## Your existing strengths", "# YOUR EXISTING STRENGTHS");
    assert.equal(checkStructure(text, 4).ok, true);
  });

  it("flags a roadmap with the wrong number of weeks", () => {
    const result = checkStructure(wellFormedAnswer({ weeks: 3 }), 4);
    assert.equal(result.weeksOk, false);
    assert.equal(result.weeksFound, 3);
    assert.match(result.problems[0], /weeks 1-4/);
  });

  it("flags extra weeks beyond the requested plan", () => {
    assert.equal(checkStructure(wellFormedAnswer({ weeks: 5 }), 4).weeksOk, false);
  });

  it("adapts to the requested plan length (bonus)", () => {
    assert.equal(checkStructure(wellFormedAnswer({ weeks: 8 }), 8).ok, true);
    assert.equal(checkStructure(wellFormedAnswer({ weeks: 1 }), 1).ok, true);
  });
});

describe("roadmapWeeks", () => {
  it("expands grouped week ranges for long plans", () => {
    const text = "## Learning roadmap (20 weeks)\n### Weeks 1-5\nx\n### Weeks 6–10\nx\n### Weeks 11 to 19\nx\n### Week 20\n## Project recommendations";
    assert.deepEqual(roadmapWeeks(text), Array.from({ length: 20 }, (_, i) => i + 1));
    assert.equal(checkStructure(`${text}\n## Market requirements\n## Your existing strengths\n## Skill gaps and priorities\n## Sources`, 20).weeksOk, true);
  });

  it("keeps duplicates so a repeated week fails the check", () => {
    const text = "## Learning roadmap\n### Week 1\n### Week 1\n### Week 2\n## Sources";
    assert.deepEqual(roadmapWeeks(text), [1, 1, 2]);
  });

  it("ignores week mentions outside the roadmap section", () => {
    const text = "## Learning roadmap\n### Week 1\n## Project recommendations\nWeek 2 project: build an API";
    assert.deepEqual(roadmapWeeks(text), [1]);
  });
});

describe("roadmapSection", () => {
  it("returns an empty string when there is no roadmap", () => {
    assert.equal(roadmapSection("## Sources\n- x"), "");
  });
});
