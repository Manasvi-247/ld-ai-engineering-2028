import { describe, it } from "node:test";
import assert from "node:assert/strict";
import universityInformation from "../src/data/universityInformation.js";
import {
  buildTopicIndex,
  createLookup,
  lookupUniversityInformation as lookup,
  normaliseTopic,
  TOPIC_NAMES,
} from "../src/tools/lookup.js";
import { TOPIC_ALIASES } from "../src/tools/topicAliases.js";

const ALL_TOPICS = ["attendance", "examination", "fees", "library", "assignments", "scholarship"];

function informationFor(topic) {
  return universityInformation.find((record) => record.topic === topic).information;
}

describe("starter data", () => {
  it("has the six records from the brief, unchanged", () => {
    assert.deepEqual(universityInformation, [
      { topic: "attendance", information: "Students must maintain a minimum attendance of 75%." },
      { topic: "examination", information: "End-term examinations begin on December 15." },
      { topic: "fees", information: "The semester fee payment deadline is December 5." },
      { topic: "library", information: "The library is open from 8 AM to 10 PM." },
      { topic: "assignments", information: "Late submissions carry a penalty of 10% per day." },
      { topic: "scholarship", information: "Students with a CGPA above 9 are eligible to apply for a merit scholarship." },
    ]);
  });

  it("exposes the topic names in data order", () => {
    assert.deepEqual([...TOPIC_NAMES], ALL_TOPICS);
  });
});

describe("normaliseTopic", () => {
  it("lower-cases and collapses spaces and punctuation", () => {
    assert.equal(normaliseTopic("  LIBRARY  "), "library");
    assert.equal(normaliseTopic("End-Term   Exams"), "end term exams");
    assert.equal(normaliseTopic("fees?"), "fees");
    assert.equal(normaliseTopic("\tlate_submission\n"), "late submission");
  });
});

describe("lookupUniversityInformation", () => {
  describe("exact topic match", () => {
    for (const topic of ALL_TOPICS) {
      it(`finds "${topic}"`, () => {
        assert.deepEqual(lookup(topic), {
          found: true,
          topic,
          information: informationFor(topic),
          matchedBy: "topic",
          requestedTopic: topic,
        });
      });
    }
  });

  it("ignores case and surrounding or repeated whitespace", () => {
    for (const input of ["Library", "  library ", "LIBRARY", "\nlibrary\t"]) {
      const result = lookup(input);
      assert.equal(result.found, true, input);
      assert.equal(result.topic, "library");
      assert.equal(result.matchedBy, "topic");
    }
  });

  it("is deterministic", () => {
    assert.deepEqual(lookup("fees"), lookup("fees"));
    assert.deepEqual(lookup("hostel"), lookup("hostel"));
  });

  describe("alias match", () => {
    const aliasCases = [
      ["exam", "examination"],
      ["exams", "examination"],
      ["End-Term", "examination"],
      ["end term exams", "examination"],
      ["test", "examination"],
      ["fee", "fees"],
      ["Payment", "fees"],
      ["tuition", "fees"],
      ["library hours", "library"],
      ["library closing time", "library"],
      ["assignment", "assignments"],
      ["late submission", "assignments"],
      ["deadline penalty", "assignments"],
      ["scholarships", "scholarship"],
      ["merit", "scholarship"],
      ["minimum attendance", "attendance"],
    ];

    for (const [input, topic] of aliasCases) {
      it(`maps "${input}" to ${topic}`, () => {
        const result = lookup(input);
        assert.equal(result.found, true);
        assert.equal(result.topic, topic);
        assert.equal(result.matchedBy, "alias");
        assert.equal(result.information, informationFor(topic));
        assert.equal(result.requestedTopic, input);
      });
    }
  });

  describe("not found", () => {
    for (const input of ["hostel", "wifi", "hostel wifi", "Wi-Fi password", "canteen", "deadline", "libraries open late", "fees exams", ""]) {
      it(`returns not found for ${JSON.stringify(input)}`, () => {
        const result = lookup(input);
        assert.equal(result.found, false);
        assert.equal(result.requestedTopic, input.trim());
        assert.deepEqual(result.availableTopics, ALL_TOPICS);
        assert.equal("information" in result, false);
      });
    }

    it("treats whitespace-only input as not found", () => {
      assert.equal(lookup("   ").found, false);
      assert.equal(lookup("   ").requestedTopic, "");
    });

    it("returns a fresh topic list each time, so callers cannot change it", () => {
      lookup("hostel").availableTopics.push("hostel");
      assert.deepEqual(lookup("hostel").availableTopics, ALL_TOPICS);
    });
  });

  it("rejects a non-string topic", () => {
    assert.throws(() => lookup(42), TypeError);
    assert.throws(() => lookup(undefined), TypeError);
  });

  it("never changes the starter data", () => {
    const before = structuredClone(universityInformation);
    for (const input of ["library", "exams", "hostel", "  FEES "]) {
      lookup(input);
    }
    assert.deepEqual(universityInformation, before);
  });
});

describe("topic aliases", () => {
  it("only point at topics that exist", () => {
    for (const topic of Object.keys(TOPIC_ALIASES)) {
      assert.ok(ALL_TOPICS.includes(topic), topic);
    }
  });

  it("never map one word to two topics", () => {
    const seen = new Map();
    for (const [topic, words] of Object.entries(TOPIC_ALIASES)) {
      for (const word of words) {
        const key = normaliseTopic(word);
        assert.ok(!seen.has(key) || seen.get(key) === topic, `"${word}" used by ${seen.get(key)} and ${topic}`);
        assert.ok(!ALL_TOPICS.includes(key) || key === topic, `"${word}" shadows the topic "${key}"`);
        seen.set(key, topic);
      }
    }
  });
});

describe("createLookup", () => {
  it("works over other records, so the answer follows the data", () => {
    const custom = createLookup({ records: [{ topic: "library", information: "Open 24 hours." }], aliases: {} });
    assert.equal(custom("library").information, "Open 24 hours.");
    assert.equal(custom("library hours").found, false);
    assert.deepEqual(custom("x").availableTopics, ["library"]);
  });

  it("checks topic names before aliases, and ignores an alias equal to its own topic", () => {
    const custom = createLookup({ records: [{ topic: "fees", information: "F" }], aliases: { fees: ["Fees", "fee"] } });
    assert.equal(custom("fees").matchedBy, "topic");
    assert.equal(custom("fee").matchedBy, "alias");
  });

  it("fails fast on an alias that is another topic's name", () => {
    const records = [{ topic: "fees", information: "F" }, { topic: "payment", information: "P" }];
    assert.throws(() => buildTopicIndex(records, { fees: ["payment"] }), /ambiguous: "payment" and "fees"/);
  });

  it("fails fast on an alias for an unknown topic", () => {
    assert.throws(() => buildTopicIndex([{ topic: "fees", information: "F" }], { hostel: ["dorm"] }), /unknown topic "hostel"/);
  });

  it("fails fast on an alias shared by two topics", () => {
    const records = [{ topic: "fees", information: "F" }, { topic: "assignments", information: "A" }];
    assert.throws(() => buildTopicIndex(records, { fees: ["deadline"], assignments: ["deadline"] }), /ambiguous/);
  });
});
