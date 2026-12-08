/** Names the model uses to call the tools (the JavaScript variable names are separate). */
export const TOOL_NAMES = Object.freeze({
  TOTAL: "get_total_expenses",
  CATEGORY: "get_category_expenses",
  BREAKDOWN: "get_expense_breakdown",
  BUDGET: "get_budget_status",
  ADD: "add_expense",
});

export const ALL_TOOL_NAMES = Object.freeze(Object.values(TOOL_NAMES));
