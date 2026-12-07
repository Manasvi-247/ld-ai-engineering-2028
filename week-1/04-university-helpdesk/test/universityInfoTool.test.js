import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ToolInputParsingException } from "@langchain/core/tools";
import universityInformation from "../src/data/universityInformation.js";
import {
  createUniversityInfoTool,
  describeLookup,
  formatArgs,
  TOOL_NAME,
  toToolOutput,
} from "../src/tools/universityInfoTool.js";
import { captureLogger } from "./helpers.js";

function setup() {
  const { logger, lines } = captureLogger();
  let clock = 0;
  const universityTool = createUniversityInfoTool({ logger, now: () => (clock += 2) });
  return { universityTool, lines };
}

describe("get_university_information tool", () => {
  it("has a clear name, description and a described string schema", () => {
    const { universityTool } = setup();
    assert.equal(universityTool.name, "get_university_information");
    assert.match(universityTool.description, /university's official record/);
    assert.match(universityTool.description, /attendance, examination, fees, library, assignments, scholarship/);
    assert.match(universityTool.description, /several times/);
    const topic = universityTool.schema.shape.topic;
    assert.equal(topic.type, "string");
    assert.match(topic.description, /short university topic name/);
  });

  it("does not put the policy texts in its description or schema", () => {
    const { universityTool } = setup();
    const metadata = universityTool.description + universityTool.schema.shape.topic.description;
    for (const { information } of universityInformation) {
      assert.equal(metadata.includes(information), false, information);
    }
  });

  describe("invoke with valid input", () => {
    it("returns the matching record as JSON", async () => {
      const { universityTool } = setup();
      const output = await universityTool.invoke({ topic: "library" });
      assert.equal(typeof output, "string");
      assert.deepEqual(JSON.parse(output), {
        found: true,
        topic: "library",
        information: "The library is open from 8 AM to 10 PM.",
      });
    });

    it("resolves aliases, case and spaces", async () => {
      const { universityTool } = setup();
      const output = JSON.parse(await universityTool.invoke({ topic: "  End-Term EXAMS " }));
      assert.equal(output.topic, "examination");
      assert.equal(output.information, "End-term examinations begin on December 15.");
    });

    it("returns a not-found result with the available topics for an unknown topic", async () => {
      const { universityTool } = setup();
      const output = JSON.parse(await universityTool.invoke({ topic: "hostel wifi password" }));
      assert.equal(output.found, false);
      assert.equal(output.requestedTopic, "hostel wifi password");
      assert.match(output.message, /no information on this topic\. Do not guess/);
      assert.deepEqual(output.availableTopics, ["attendance", "examination", "fees", "library", "assignments", "scholarship"]);
    });

    it("treats an empty topic as not found rather than an error", async () => {
      const { universityTool } = setup();
      assert.equal(JSON.parse(await universityTool.invoke({ topic: "" })).found, false);
    });
  });

  describe("invoke with invalid input (zod rejects, callback never runs)", () => {
    const invalidInputs = [
      ["a number", { topic: 42 }],
      ["null", { topic: null }],
      ["an array", { topic: ["library"] }],
      ["an object", { topic: { name: "library" } }],
      ["a missing topic", {}],
    ];

    for (const [label, input] of invalidInputs) {
      it(`rejects ${label}`, async () => {
        const { universityTool, lines } = setup();
        await assert.rejects(universityTool.invoke(input), ToolInputParsingException);
        assert.deepEqual(lines, []);
      });
    }
  });

  describe("execution log", () => {
    it("logs every real execution with the input, outcome and timing", async () => {
      const { universityTool, lines } = setup();
      await universityTool.invoke({ topic: "library" });
      await universityTool.invoke({ topic: "exams" });
      await universityTool.invoke({ topic: "hostel" });
      assert.deepEqual(lines, [
        `[tool]  direct ${TOOL_NAME} {topic:"library"} → found: library (2ms)`,
        `[tool]  direct ${TOOL_NAME} {topic:"exams"} → found: examination (alias "exams") (2ms)`,
        `[tool]  direct ${TOOL_NAME} {topic:"hostel"} → not found (2ms)`,
      ]);
    });

    it("uses the request id and logger from the agent run context when present", async () => {
      const own = captureLogger();
      const run = captureLogger();
      const universityTool = createUniversityInfoTool({ logger: own.logger, now: () => 0 });
      await universityTool.invoke({ topic: "fees" }, { context: { trace: { id: "ab12", logger: run.logger } } });
      assert.deepEqual(own.lines, []);
      assert.deepEqual(run.lines, [`[tool]  ab12 ${TOOL_NAME} {topic:"fees"} → found: fees (<1ms)`]);
    });
  });

  it("never changes the starter data", async () => {
    const { universityTool } = setup();
    const before = structuredClone(universityInformation);
    await universityTool.invoke({ topic: "scholarship" });
    await universityTool.invoke({ topic: "wifi" });
    assert.deepEqual(universityInformation, before);
  });
});

describe("tool output helpers", () => {
  it("formats arguments on one short line", () => {
    assert.equal(formatArgs({ topic: "library" }), '{topic:"library"}');
    assert.equal(formatArgs({ topic: 5 }), "{topic:5}");
    assert.equal(formatArgs(undefined), "{}");
    assert.ok(formatArgs({ topic: "x".repeat(300) }).length <= 100);
  });

  it("describes found, alias and not-found results", () => {
    assert.equal(describeLookup({ found: true, topic: "fees", matchedBy: "topic" }), "found: fees");
    assert.equal(describeLookup({ found: true, topic: "fees", matchedBy: "alias", requestedTopic: "tuition" }), 'found: fees (alias "tuition")');
    assert.equal(describeLookup({ found: false }), "not found");
  });

  it("sends the model only the matched record", () => {
    const output = JSON.parse(toToolOutput({ found: true, topic: "fees", information: "F", matchedBy: "alias", requestedTopic: "fee" }));
    assert.deepEqual(output, { found: true, topic: "fees", information: "F" });
  });
});
