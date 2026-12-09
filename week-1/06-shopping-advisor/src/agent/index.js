import { config } from "../config.js";
import { llm } from "../llm.js";
import { createCustomTools } from "../tools/index.js";
import { createSearchTool } from "../tools/searchTool.js";
import { createAgentRunner, createShoppingAgent } from "./createShoppingAgent.js";

/** The tools and agent are created once, when the module loads, and reused by every request. */
export const customTools = createCustomTools();

export const searchTool = createSearchTool({ apiKey: config.tavilyApiKey });

export const shoppingTools = [...customTools, searchTool];

export const shoppingAgent = createShoppingAgent({ model: llm, tools: shoppingTools });

export const runAgent = createAgentRunner(shoppingAgent);
