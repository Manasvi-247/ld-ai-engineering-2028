import { llm } from "../llm.js";
import { createUniversityInfoTool } from "../tools/universityInfoTool.js";
import { createAgentRunner, createHelpdeskAgent } from "./createHelpdeskAgent.js";

/** The tool and agent are created once, when the module loads, and reused by every request. */
export const universityTool = createUniversityInfoTool();

export const helpdeskAgent = createHelpdeskAgent({ model: llm, universityTool });

export const runAgent = createAgentRunner(helpdeskAgent);
