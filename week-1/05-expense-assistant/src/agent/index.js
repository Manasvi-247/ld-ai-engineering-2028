import { ledger, pendingChanges } from "../expenses/state.js";
import { llm } from "../llm.js";
import { createExpenseTools } from "../tools/index.js";
import { createAgentRunner, createExpenseAgent } from "./createExpenseAgent.js";

/** The tools and agent are created once, when the module loads, and reused by every request. */
export const expenseTools = createExpenseTools({ ledger, pendingChanges });

export const expenseAgent = createExpenseAgent({ model: llm, tools: expenseTools });

export const runAgent = createAgentRunner(expenseAgent);
