import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pendingNotices, unverifiedResponse, verifiedSummary } from "../src/assistant/disclosures.js";
import { checkAmounts, collectBackedAmounts, extractAmounts } from "../src/assistant/numbersGuard.js";
import { createLedger } from "../src/expenses/ledger.js";
import { createPendingChanges } from "../src/expenses/pendingChanges.js";
import { createExpenseTools } from "../src/tools/index.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { silentLogger } from "../src/utils/logger.js";

/** Real tool outputs, so the summary is tested against what the tools really return. */
async function realResults(calls, ledger = createLedger()) {
  const tools = createExpenseTools({ ledger, pendingChanges: createPendingChanges({ createId: () => "exp_0000abcd" }), logger: silentLogger });
  const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
  const results = [];
  for (const [name, args = {}] of calls) {
    results.push({ name, output: JSON.parse(await byName[name].invoke(args)) });
  }
  return results;
}

describe("unverifiedResponse", () => {
  it("says what it can answer and states no figures", () => {
    const text = unverifiedResponse();
    assert.match(text, /^I couldn't verify this against your expense records/);
    assert.match(text, /\(food, travel, shopping, entertainment and utilities\)/);
    assert.deepEqual(extractAmounts(text), []);
  });
});

describe("verifiedSummary", () => {
  it("is built only from the tool results, breakdown first", async () => {
    const results = await realResults([[TOOL_NAMES.BUDGET], [TOOL_NAMES.BREAKDOWN]]);
    assert.equal(
      verifiedSummary(results),
      "Here are the figures I could verify in your expense records. Spending by category: shopping INR 5,500, " +
        "entertainment INR 2,200, food INR 2,200, travel INR 1,800, utilities INR 1,800 (total INR 13,500). " +
        "The highest is shopping at INR 5,500. Monthly budget: INR 20,000; spent INR 13,500; remaining INR 6,500.",
    );
  });

  it("covers totals, found and not-found categories, and proposals", async () => {
    const results = await realResults([
      [TOOL_NAMES.TOTAL],
      [TOOL_NAMES.CATEGORY, { category: "groceries" }],
      [TOOL_NAMES.CATEGORY, { category: "rent" }],
      [TOOL_NAMES.BUDGET, { proposedAmount: 8000 }],
      [TOOL_NAMES.BUDGET, { proposedAmount: 5000 }],
    ]);
    const text = verifiedSummary(results);
    assert.match(text, /Total spent this month: INR 13,500\./);
    assert.match(text, /Spent on food: INR 2,200\./);
    assert.match(text, /There is no recorded category called "rent"\./);
    assert.match(text, /An extra INR 8,000 would exceed the budget by INR 1,500\./);
    assert.match(text, /An extra INR 5,000 would fit, leaving INR 1,500\./);
  });

  it("describes ties, overspending and an empty month", async () => {
    const tied = createLedger({ expenses: [{ id: 1, category: "food", amount: 15000 }, { id: 2, category: "travel", amount: 15000 }] });
    const text = verifiedSummary(await realResults([[TOOL_NAMES.BREAKDOWN], [TOOL_NAMES.BUDGET]], tied));
    assert.match(text, /The highest are food and travel at INR 15,000 each\./);
    assert.match(text, /spent INR 30,000, which is INR 10,000 over budget\./);
    assert.match(verifiedSummary(await realResults([[TOOL_NAMES.BREAKDOWN]], createLedger({ expenses: [] }))), /no recorded expenses/);
  });

  it("removes duplicate sentences", async () => {
    const results = await realResults([[TOOL_NAMES.TOTAL], [TOOL_NAMES.TOTAL]]);
    assert.equal(verifiedSummary(results).match(/Total spent/g).length, 1);
  });

  it("always passes the numbers guard against its own results", async () => {
    const results = await realResults([
      [TOOL_NAMES.BREAKDOWN],
      [TOOL_NAMES.TOTAL],
      [TOOL_NAMES.CATEGORY, { category: "food" }],
      [TOOL_NAMES.BUDGET, { proposedAmount: 8000 }],
    ]);
    const backed = collectBackedAmounts(results.map(({ output }) => output));
    assert.deepEqual(checkAmounts(verifiedSummary(results), backed).unbacked, []);
  });
});

describe("pendingNotices", () => {
  it("writes the exact confirmation instructions for each proposed expense", async () => {
    const results = await realResults([[TOOL_NAMES.TOTAL], [TOOL_NAMES.ADD, { category: "food", amount: 500 }]]);
    assert.deepEqual(pendingNotices(results), [
      'Pending confirmation: add INR 500 to food. Nothing has been saved yet. To add it, send {"confirmExpense":"exp_0000abcd"} within 5 minutes.',
    ]);
  });

  it("is empty when nothing was proposed", async () => {
    assert.deepEqual(pendingNotices(await realResults([[TOOL_NAMES.TOTAL]])), []);
  });
});
