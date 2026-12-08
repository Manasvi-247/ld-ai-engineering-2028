import { tool } from "@langchain/core/tools";
import { formatMs, oneLine } from "../utils/logger.js";

/** Request id shown in the log when a tool is invoked directly, outside an agent run. */
export const DIRECT_CALL_ID = "direct";

/** `{category:"food"}`: the arguments on one short log line. */
export function formatArgs(args) {
  const parts = Object.entries(args ?? {}).map(([key, value]) => `${key}:${JSON.stringify(value)}`);
  return oneLine(`{${parts.join(",")}}`, 100);
}

/**
 * Wraps one business function as a LangChain tool, with the conventions every
 * tool in this app shares:
 *
 * - `run(args)` calls the business function (zod has already checked the
 *   argument types by then); `toOutput(result)` shapes what the model
 *   receives, as JSON text.
 * - A RangeError from `run` (for example an amount over the limit) becomes an
 *   `{ "error": "..." }` result, so the model can explain the problem.
 * - Every real execution is logged with its input, a short outcome from
 *   `summarise(result)` and its timing. Inside an agent run the request id and
 *   logger come from the run context; called directly with `tool.invoke(...)`
 *   the tool uses its own logger.
 */
export function defineTool({ name, description, schema, run, toOutput = (result) => result, summarise, logger, now }) {
  return tool(
    async (args, config) => {
      const trace = config?.context?.trace;
      const started = now();
      let output;
      let outcome;
      try {
        const result = run(args);
        output = toOutput(result);
        outcome = summarise(result);
      } catch (error) {
        if (!(error instanceof RangeError)) {
          throw error;
        }
        output = { error: error.message };
        outcome = `invalid: ${oneLine(error.message, 80)}`;
      }
      const elapsed = formatMs(now() - started);
      (trace?.logger ?? logger).tool(trace?.id ?? DIRECT_CALL_ID, `${name} ${formatArgs(args)} → ${outcome} (${elapsed})`);
      return JSON.stringify(output);
    },
    { name, description, schema },
  );
}
