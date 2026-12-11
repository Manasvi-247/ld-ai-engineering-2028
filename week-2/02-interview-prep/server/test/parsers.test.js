import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { normaliseVerdict, parseFeedback, parseQuestions } from "../services/parsers.js";

describe("parseQuestions", () => {
  test("a well-formed model answer: numbers, text and topics", () => {
    const text = [
      "1. Explain what a closure is and give one practical use for it. [JavaScript]",
      "2. How does React decide when to re-render a component? [React]",
      "3. What is the difference between localStorage and sessionStorage? [Browser APIs]",
      "4. Why should a list rendered in React have stable keys? [React]",
      "5. What does the event loop do when a promise resolves? [JavaScript]",
    ].join("\n");

    const result = parseQuestions(text, 5);

    assert.equal(result.ok, true);
    assert.equal(result.questions.length, 5);
    assert.deepEqual(result.questions[0], {
      number: 1,
      text: "Explain what a closure is and give one practical use for it.",
      topic: "JavaScript",
    });
    assert.equal(result.questions[2].topic, "Browser APIs");
    assert.deepEqual(result.questions.map((q) => q.number), [1, 2, 3, 4, 5]);
  });

  test("messy Markdown: intro, headings, bold numbers, bullets, blank lines and an outro", () => {
    const text = [
      "Sure! Here are 3 questions for an Intermediate Frontend Developer:",
      "",
      "### Questions",
      "**1.** **Explain** event delegation. **[Browser APIs]**",
      "",
      "- 2) What problem does useMemo solve? [React]",
      "Q3: Write a debounce function. (Topic: JavaScript)",
      "",
      "Good luck with your interview!",
    ].join("\n");

    const result = parseQuestions(text, 3);

    assert.equal(result.ok, true);
    assert.deepEqual(
      result.questions.map((q) => [q.number, q.text, q.topic]),
      [
        [1, "Explain event delegation.", "Browser APIs"],
        [2, "What problem does useMemo solve?", "React"],
        [3, "Write a debounce function.", "JavaScript"],
      ],
    );
  });

  test("a question without a topic keeps topic null; code brackets are not topics", () => {
    const result = parseQuestions("1. What does arr[i] return when i is out of range?\n2. What is arr[i]", 2);
    assert.equal(result.ok, true);
    assert.equal(result.questions[0].topic, null);
    assert.equal(result.questions[1].text, "What is arr[i]");
    assert.equal(result.questions[1].topic, null);
  });

  test("plain parentheses stay part of the question", () => {
    const result = parseQuestions("1. Compare == and === (with examples)", 1);
    assert.equal(result.questions[0].text, "Compare == and === (with examples)");
    assert.equal(result.questions[0].topic, null);
  });

  test("a wrapped question continues on the next line; Windows line endings are fine", () => {
    const result = parseQuestions("1. Write a function that flattens\r\n   a nested array. [JavaScript]\r\n2. Explain CORS. [Browser APIs]", 2);
    assert.equal(result.ok, true);
    assert.equal(result.questions[0].text, "Write a function that flattens a nested array.");
    assert.equal(result.questions[0].topic, "JavaScript");
  });

  test("numbering from the model is replaced by position (duplicates, gaps)", () => {
    const result = parseQuestions("1. First question here\n1. Second question here\n7. Third question here", 3);
    assert.deepEqual(result.questions.map((q) => q.number), [1, 2, 3]);
  });

  test("fewer questions than requested → not ok", () => {
    const result = parseQuestions("1. Explain closures. [JavaScript]\n2. Explain hoisting. [JavaScript]", 5);
    assert.deepEqual(result, { ok: false, reason: "expected 5, got 2" });
  });

  test("more questions than requested → not ok", () => {
    const text = Array.from({ length: 6 }, (_, i) => `${i + 1}. Question number ${i + 1}?`).join("\n");
    assert.equal(parseQuestions(text, 5).ok, false);
  });

  test("prose with no numbered lines → not ok", () => {
    assert.equal(parseQuestions("I cannot help with that request.", 1).ok, false);
  });

  test("lines too short to be a question are ignored", () => {
    assert.equal(parseQuestions("1. Hi\n2. Explain closures in JavaScript.", 1).ok, true);
  });

  test("empty, whitespace, non-string and oversized input → not ok", () => {
    for (const input of ["", "   \n ", null, undefined, 42, "1. x ".repeat(6000)]) {
      assert.equal(parseQuestions(input, 1).ok, false);
    }
  });

  test("very long question text is capped at 1000 characters", () => {
    const result = parseQuestions(`1. ${"a".repeat(1500)}`, 1);
    assert.equal(result.questions[0].text.length, 1000);
  });
});

describe("parseFeedback", () => {
  test("a well-formed evaluator answer", () => {
    const text = `Verdict: Correct
Correct points:
- A closure is a function bundled with its lexical environment
- The counter example keeps private state
Missing concepts:
- None
Reasoning: Accurate and well illustrated for an Intermediate candidate.
One improvement: Mention a common pitfall, such as closures in loops with var.`;

    const result = parseFeedback(text);

    assert.deepEqual(result, {
      ok: true,
      sections: {
        verdict: "Correct",
        correctPoints: [
          "A closure is a function bundled with its lexical environment",
          "The counter example keeps private state",
        ],
        missingConcepts: [],
        reasoning: "Accurate and well illustrated for an Intermediate candidate.",
        improvement: "Mention a common pitfall, such as closures in loops with var.",
      },
    });
  });

  test("messy Markdown: bold labels, headings, mixed bullets, inline None, multi-line reasoning", () => {
    const text = `Here is my evaluation.

**Verdict:** **Partially Correct**

### Correct points:
* Mentions that inner functions can read outer variables
• Uses a counter example

**Missing concepts:** None.

**Reasoning** - The idea is right but scope is described vaguely.
It does not say when the closure is created.

**One improvement:** Explain lexical scoping with a two-line example.`;

    const result = parseFeedback(text);

    assert.equal(result.ok, true);
    assert.equal(result.sections.verdict, "Partially correct");
    assert.deepEqual(result.sections.correctPoints, [
      "Mentions that inner functions can read outer variables",
      "Uses a counter example",
    ]);
    assert.deepEqual(result.sections.missingConcepts, []);
    assert.equal(
      result.sections.reasoning,
      "The idea is right but scope is described vaguely. It does not say when the closure is created.",
    );
    assert.equal(result.sections.improvement, "Explain lexical scoping with a two-line example.");
  });

  test("numbered items, 'Improvement:' label and lowercase labels", () => {
    const text = "verdict: incorrect\ncorrect points: none\nmissing concepts:\n1. Closures capture variables, not values\n2) Scope chain\nreasoning: Confuses closures with classes.\nImprovement: Re-read how scope works.";
    const result = parseFeedback(text);
    assert.equal(result.ok, true);
    assert.equal(result.sections.verdict, "Incorrect");
    assert.deepEqual(result.sections.correctPoints, []);
    assert.deepEqual(result.sections.missingConcepts, ["Closures capture variables, not values", "Scope chain"]);
    assert.equal(result.sections.improvement, "Re-read how scope works.");
  });

  test("a bullet that starts with a label word in prose is content, not a new section", () => {
    const text = "Verdict: Correct\nCorrect points:\n- Reasoning about scope is clear\nOne improvement: Add an example.";
    const result = parseFeedback(text);
    assert.deepEqual(result.sections.correctPoints, ["Reasoning about scope is clear"]);
    assert.equal(result.sections.reasoning, "");
  });

  test("missing reasoning or bullet sections are allowed (empty)", () => {
    const result = parseFeedback("Verdict: Correct\nOne improvement: Practise explaining it aloud.");
    assert.equal(result.ok, true);
    assert.deepEqual(result.sections.correctPoints, []);
    assert.deepEqual(result.sections.missingConcepts, []);
    assert.equal(result.sections.reasoning, "");
  });

  test("missing verdict → not ok", () => {
    assert.deepEqual(parseFeedback("Correct points:\n- Good\nOne improvement: More depth."), {
      ok: false,
      reason: "no verdict",
    });
  });

  test("a verdict outside the three values → not ok", () => {
    assert.deepEqual(parseFeedback("Verdict: Excellent\nOne improvement: More depth."), {
      ok: false,
      reason: "unknown verdict",
    });
  });

  test("missing improvement → not ok", () => {
    assert.deepEqual(parseFeedback("Verdict: Correct\nReasoning: Fine."), { ok: false, reason: "no improvement" });
    assert.equal(parseFeedback("Verdict: Correct\nOne improvement:").ok, false);
  });

  test("empty, whitespace, non-string and oversized input → not ok", () => {
    for (const input of ["", "  ", null, {}, `Verdict: Correct\nOne improvement: ${"x".repeat(20_001)}`]) {
      assert.equal(parseFeedback(input).ok, false);
    }
  });
});

describe("normaliseVerdict", () => {
  for (const [input, expected] of [
    ["Correct", "Correct"],
    ["correct.", "Correct"],
    ["CORRECT — well done", "Correct"],
    ["Partially correct", "Partially correct"],
    ["partially-correct", "Partially correct"],
    ["Partly correct", "Partially correct"],
    ["Partial", "Partially correct"],
    ["Incorrect", "Incorrect"],
    ["Not correct", "Incorrect"],
    ["Wrong", "Incorrect"],
    ["Excellent", null],
    ["", null],
    [undefined, null],
  ]) {
    test(`${JSON.stringify(input)} → ${expected}`, () => assert.equal(normaliseVerdict(input), expected));
  }
});
