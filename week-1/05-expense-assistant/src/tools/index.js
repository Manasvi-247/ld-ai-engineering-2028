import { createLogger } from "../utils/logger.js";
import { createAddExpenseTool } from "./addExpenseTool.js";
import { createReadTools } from "./readTools.js";

/**
 * All five tools for the agent: the four read-only tools from the brief and
 * the add_expense bonus tool, which can only propose a change.
 *
 * Note what is NOT passed in: the add_expense tool receives the pending-change
 * store but not the ledger, so no tool is able to write an expense.
 */
export function createExpenseTools({ ledger, pendingChanges, logger = createLogger(), now = performance.now.bind(performance) }) {
  return [...createReadTools({ ledger, logger, now }), createAddExpenseTool({ pendingChanges, logger, now })];
}
