import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ToolInputParsingException } from "@langchain/core/tools";
import { expenses } from "../src/data/expenses.js";
import { createLedger } from "../src/expenses/ledger.js";
import { createPendingChanges } from "../src/expenses/pendingChanges.js";
import { formatArgs } from "../src/tools/defineTool.js";
import { createExpenseTools } from "../src/tools/index.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { captureLogger } from "./helpers.js";

function setup({ ledger = createLedger() } = {}) {
  const { logger, lines } = captureLogger();
  let clock = 0;
  const pendingChanges = createPendingChanges({ createId: () => "exp_0000abcd" });
  const tools = createExpenseTools({ ledger, pendingChanges, logger, now: () => (clock += 2) });
  const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
  const invoke = async (name, input) => JSON.parse(await byName[name].invoke(input));
  return { tools, byName, invoke, ledger, pendingChanges, lines };
}

describe("tool definitions", () => {
  it("registers five tools with distinct names, in a fixed order", () => {
    const { tools } = setup();
    assert.deepEqual(
      tools.map((tool) => tool.name),
      ["get_total_expenses", "get_category_expenses", "get_expense_breakdown", "get_budget_status", "add_expense"],
    );
  });

  it("describes when to use each tool", () => {
    const { byName } = setup();
    assert.match(byName[TOOL_NAMES.TOTAL].description, /Use it for questions about overall spending/);
    assert.match(byName[TOOL_NAMES.CATEGORY].description, /Use it when the user asks about a specific category/);
    assert.match(byName[TOOL_NAMES.BREAKDOWN].description, /Use it to find where most money goes/);
    assert.match(byName[TOOL_NAMES.BUDGET].description, /pass it as proposedAmount/);
    assert.match(byName[TOOL_NAMES.ADD].description, /does NOT save anything/);
  });

  it("uses an empty object schema for the tools that take no arguments", () => {
    const { byName } = setup();
    for (const name of [TOOL_NAMES.TOTAL, TOOL_NAMES.BREAKDOWN]) {
      assert.equal(byName[name].schema.type, "object");
      assert.deepEqual(Object.keys(byName[name].schema.shape), []);
    }
  });

  it("describes every schema field", () => {
    const { tools } = setup();
    for (const tool of tools) {
      for (const [field, schema] of Object.entries(tool.schema.shape)) {
        assert.ok(schema.description?.length > 10, `${tool.name}.${field} has no description`);
      }
    }
  });

  it("keeps expense amounts out of the tool metadata", () => {
    const { tools } = setup();
    const metadata = tools.map((tool) => tool.description + JSON.stringify(tool.schema.shape)).join(" ");
    for (const amount of ["13,500", "13500", "2,200", "5,500", "6,500", "20,000", "20000"]) {
      assert.equal(metadata.includes(amount), false, amount);
    }
  });
});

describe("get_total_expenses", () => {
  it("returns the total with ready-made text", async () => {
    const { invoke } = setup();
    assert.deepEqual(await invoke(TOOL_NAMES.TOTAL, {}), {
      currency: "INR",
      totalSpent: 13500,
      totalSpentText: "INR 13,500",
      expenseCount: 10,
    });
  });
});

describe("get_category_expenses", () => {
  it("returns the amount for a category", async () => {
    const { invoke } = setup();
    assert.deepEqual(await invoke(TOOL_NAMES.CATEGORY, { category: "food" }), {
      found: true,
      category: "food",
      currency: "INR",
      amount: 2200,
      amountText: "INR 2,200",
      expenseCount: 3,
    });
  });

  it("resolves an alias and says what was asked for", async () => {
    const { invoke } = setup();
    const output = await invoke(TOOL_NAMES.CATEGORY, { category: "  Groceries " });
    assert.deepEqual([output.category, output.requestedCategory, output.amountText], ["food", "Groceries", "INR 2,200"]);
  });

  it("returns not found for rent, with the known categories and no amount", async () => {
    const { invoke } = setup();
    const output = await invoke(TOOL_NAMES.CATEGORY, { category: "rent" });
    assert.equal(output.found, false);
    assert.equal(output.requestedCategory, "rent");
    assert.match(output.message, /no recorded category/);
    assert.deepEqual(output.knownCategories, ["food", "travel", "shopping", "entertainment", "utilities"]);
    assert.equal("amount" in output, false);
  });
});

describe("get_expense_breakdown", () => {
  it("returns every category, highest first, with the highest and the total", async () => {
    const { invoke } = setup();
    const output = await invoke(TOOL_NAMES.BREAKDOWN, {});
    assert.deepEqual(
      output.categories.map(({ category, amountText }) => `${category} ${amountText}`),
      ["shopping INR 5,500", "entertainment INR 2,200", "food INR 2,200", "travel INR 1,800", "utilities INR 1,800"],
    );
    assert.deepEqual(output.highest, { categories: ["shopping"], amount: 5500, amountText: "INR 5,500" });
    assert.equal(output.totalSpentText, "INR 13,500");
  });

  it("returns highest null when there are no expenses", async () => {
    const { invoke } = setup({ ledger: createLedger({ expenses: [] }) });
    const output = await invoke(TOOL_NAMES.BREAKDOWN, {});
    assert.deepEqual([output.categories, output.highest, output.totalSpentText], [[], null, "INR 0"]);
  });
});

describe("get_budget_status", () => {
  it("returns budget, spent and remaining", async () => {
    const { invoke } = setup();
    assert.deepEqual(await invoke(TOOL_NAMES.BUDGET, {}), {
      currency: "INR",
      monthlyBudget: 20000,
      monthlyBudgetText: "INR 20,000",
      totalSpent: 13500,
      totalSpentText: "INR 13,500",
      remaining: 6500,
      remainingText: "INR 6,500",
      withinBudget: true,
    });
  });

  it("says another INR 8,000 would go over by INR 1,500", async () => {
    const { invoke } = setup();
    const { proposal } = await invoke(TOOL_NAMES.BUDGET, { proposedAmount: 8000 });
    assert.deepEqual(proposal, { amount: 8000, amountText: "INR 8,000", fitsBudget: false, overBy: 1500, overByText: "INR 1,500" });
  });

  it("says an amount that fits leaves the rest", async () => {
    const { invoke } = setup();
    const { proposal } = await invoke(TOOL_NAMES.BUDGET, { proposedAmount: 5000 });
    assert.deepEqual(proposal, { amount: 5000, amountText: "INR 5,000", fitsBudget: true, remainingAfter: 1500, remainingAfterText: "INR 1,500" });
  });

  it("reports overspending when the records already exceed the budget", async () => {
    const ledger = createLedger({ expenses: [{ id: 1, category: "shopping", amount: 21000 }] });
    const { invoke } = setup({ ledger });
    const output = await invoke(TOOL_NAMES.BUDGET, {});
    assert.deepEqual([output.withinBudget, output.remainingText, output.overspentByText], [false, "INR 0", "INR 1,000"]);
  });

  it("returns an error result for a proposed amount over the limit", async () => {
    const { invoke } = setup();
    assert.deepEqual(await invoke(TOOL_NAMES.BUDGET, { proposedAmount: 2_000_000 }), {
      error: "proposedAmount must be at most INR 10,00,000.",
    });
  });
});

describe("read-only tools", () => {
  it("read the ledger's current records on every call", async () => {
    const { invoke, ledger } = setup();
    ledger.add({ category: "food", amount: 500 });
    assert.equal((await invoke(TOOL_NAMES.TOTAL, {})).totalSpent, 14000);
    assert.equal((await invoke(TOOL_NAMES.CATEGORY, { category: "food" })).amount, 2700);
  });

  it("never change the ledger or the starter data", async () => {
    const before = structuredClone(expenses);
    const { invoke, ledger } = setup();
    await invoke(TOOL_NAMES.TOTAL, {});
    await invoke(TOOL_NAMES.CATEGORY, { category: "food" });
    await invoke(TOOL_NAMES.BREAKDOWN, {});
    await invoke(TOOL_NAMES.BUDGET, { proposedAmount: 8000 });
    assert.deepEqual(ledger.list(), before);
    assert.deepEqual(expenses, before);
  });
});

describe("invalid arguments (zod rejects, the callback never runs)", () => {
  for (const [name, input] of [
    [TOOL_NAMES.CATEGORY, { category: 42 }],
    [TOOL_NAMES.CATEGORY, {}],
    [TOOL_NAMES.BUDGET, { proposedAmount: "8000" }],
    [TOOL_NAMES.BUDGET, { proposedAmount: -8000 }],
    [TOOL_NAMES.ADD, { category: "food" }],
    [TOOL_NAMES.ADD, { category: "food", amount: 0 }],
  ]) {
    it(`rejects ${name} ${JSON.stringify(input)}`, async () => {
      const { byName, lines } = setup();
      await assert.rejects(byName[name].invoke(input), ToolInputParsingException);
      assert.deepEqual(lines, []);
    });
  }
});

describe("execution log", () => {
  it("logs every real execution with input, outcome and timing", async () => {
    const { invoke, lines } = setup();
    await invoke(TOOL_NAMES.TOTAL, {});
    await invoke(TOOL_NAMES.CATEGORY, { category: "food" });
    await invoke(TOOL_NAMES.CATEGORY, { category: "groceries" });
    await invoke(TOOL_NAMES.CATEGORY, { category: "rent" });
    await invoke(TOOL_NAMES.BREAKDOWN, {});
    await invoke(TOOL_NAMES.BUDGET, {});
    await invoke(TOOL_NAMES.BUDGET, { proposedAmount: 8000 });
    await invoke(TOOL_NAMES.BUDGET, { proposedAmount: 5000 });
    await invoke(TOOL_NAMES.BUDGET, { proposedAmount: 1.234 });
    await invoke(TOOL_NAMES.ADD, { category: "food", amount: 500 });
    assert.deepEqual(lines, [
      "[tool]  direct get_total_expenses {} → INR 13,500 across 10 expenses (2ms)",
      '[tool]  direct get_category_expenses {category:"food"} → food INR 2,200 (2ms)',
      '[tool]  direct get_category_expenses {category:"groceries"} → food INR 2,200 (alias "groceries") (2ms)',
      '[tool]  direct get_category_expenses {category:"rent"} → not found (2ms)',
      "[tool]  direct get_expense_breakdown {} → 5 categories, highest shopping INR 5,500 (2ms)",
      "[tool]  direct get_budget_status {} → remaining INR 6,500 of INR 20,000 (2ms)",
      "[tool]  direct get_budget_status {proposedAmount:8000} → remaining INR 6,500 of INR 20,000 · +INR 8,000 over by INR 1,500 (2ms)",
      "[tool]  direct get_budget_status {proposedAmount:5000} → remaining INR 6,500 of INR 20,000 · +INR 5,000 fits, leaves INR 1,500 (2ms)",
      "[tool]  direct get_budget_status {proposedAmount:1.234} → invalid: proposedAmount must have at most 2 decimal places. (2ms)",
      '[tool]  direct add_expense {category:"food",amount:500} → pending exp_0000abcd: INR 500 to food (not saved) (2ms)',
    ]);
  });

  it("uses the request id and logger from the agent run context when present", async () => {
    const run = captureLogger();
    const { byName, lines } = setup();
    await byName[TOOL_NAMES.TOTAL].invoke({}, { context: { trace: { id: "ab12", logger: run.logger } } });
    assert.deepEqual(lines, []);
    assert.deepEqual(run.lines, ["[tool]  ab12 get_total_expenses {} → INR 13,500 across 10 expenses (2ms)"]);
  });

  it("formats arguments on one short line", () => {
    assert.equal(formatArgs({ category: "food" }), '{category:"food"}');
    assert.equal(formatArgs({}), "{}");
    assert.equal(formatArgs(undefined), "{}");
    assert.ok(formatArgs({ note: "x".repeat(300) }).length <= 100);
  });
});
