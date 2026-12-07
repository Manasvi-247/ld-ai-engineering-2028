import { config } from "../config.js";
import { llm } from "../llm.js";
import { createSearchTool } from "../tools/searchTool.js";
import { createAgentRunner, createCareerAgent } from "./createCareerAgent.js";

/** The search tool and agent are created once, when the module loads, and reused by every request. */
export const searchTool = createSearchTool({ apiKey: config.tavilyApiKey });

export const careerAgent = createCareerAgent({ model: llm, searchTool });

export const runAgent = createAgentRunner(careerAgent);
