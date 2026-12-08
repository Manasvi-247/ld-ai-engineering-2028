/**
 * Calls every tool directly, without the agent or any API key (assignment
 * steps 3 and 4): each read-only tool, an alias, an unknown category, a
 * proposed purchase, the add_expense bonus tool and an invalid argument type
 * that zod rejects. Uses its own in-memory ledger, so nothing is shared with
 * a running server.
 *
 * Usage: npm run try:tools
 */
import { createLedger } from "../src/expenses/ledger.js";
import { createPendingChanges } from "../src/expenses/pendingChanges.js";
import { createExpenseTools } from "../src/tools/index.js";

const ledger = createLedger();
const tools = Object.fromEntries(
  createExpenseTools({ ledger, pendingChanges: createPendingChanges() }).map((tool) => [tool.name, tool]),
);

const cases = [
  ["total", "get_total_expenses", {}],
  ["one category", "get_category_expenses", { category: "food" }],
  ["alias, mixed case and spaces", "get_category_expenses", { category: "  Groceries " }],
  ["unknown category", "get_category_expenses", { category: "rent" }],
  ["breakdown", "get_expense_breakdown", {}],
  ["budget", "get_budget_status", {}],
  ["proposed purchase", "get_budget_status", { proposedAmount: 8000 }],
  ["add_expense (only proposes)", "add_expense", { category: "food", amount: 500 }],
  ["invalid argument type", "get_category_expenses", { category: 42 }],
];

for (const [label, name, input] of cases) {
  console.log(`\n# ${label}: ${name}.invoke(${JSON.stringify(input)})`);
  try {
    console.log(await tools[name].invoke(input));
  } catch (error) {
    console.log(`rejected by the zod schema: ${error.message.split("\n")[0]}`);
  }
}

console.log(`\nRecords after all calls: ${ledger.list().length} (unchanged: add_expense never writes)`);
