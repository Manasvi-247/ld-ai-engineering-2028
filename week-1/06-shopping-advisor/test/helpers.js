import { AIMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { createLogger } from "../src/utils/logger.js";

let toolCallCounter = 0;

/** AI message requesting the given tool calls, each `[name, args]`. */
export function toolRequest(...calls) {
  return new AIMessage({
    content: "",
    tool_calls: calls.map(([name, args = {}]) => ({ id: `call_${(toolCallCounter += 1)}`, name, args })),
  });
}

/** Tool message carrying `output` as JSON, as the real tools return it. */
export function toolResult(name, output, options = {}) {
  return new ToolMessage({
    tool_call_id: options.toolCallId ?? `call_${(toolCallCounter += 1)}`,
    name,
    content: typeof output === "string" ? output : JSON.stringify(output),
    ...(options.status && { status: options.status }),
  });
}

/** search_product's real output for the MacBook Air. */
export const MACBOOK_OUTPUT = Object.freeze({
  found: true,
  source: "store catalogue",
  currency: "INR",
  name: "MacBook Air",
  category: "laptop",
  price: 90000,
  priceText: "INR 90,000",
  ram: "16GB",
  stock: 3,
  inStock: true,
  purchasable: true,
  availability: "In stock (3 units)",
});

/** check_stock's real output for the Dell Inspiron. */
export const DELL_STOCK_OUTPUT = Object.freeze({
  found: true,
  source: "store catalogue",
  name: "Dell Inspiron",
  category: "laptop",
  stock: 0,
  inStock: false,
  purchasable: false,
  availability: "Out of stock: cannot be purchased right now",
});

/** search_product's real output for the ASUS Vivobook. */
export const ASUS_OUTPUT = Object.freeze({
  ...MACBOOK_OUTPUT,
  name: "ASUS Vivobook",
  price: 55000,
  priceText: "INR 55,000",
  stock: 5,
  availability: "In stock (5 units)",
});

export const SOURCE_URLS = Object.freeze(["https://shop.example.com/asus-vivobook-15", "https://deals.example.in/vivobook"]);

/** TavilySearch's successful output shape. */
export function searchOutput(urls = SOURCE_URLS) {
  return {
    query: "ASUS Vivobook price India",
    results: urls.map((url, index) => ({ url, title: `Result ${index + 1}`, content: "ASUS Vivobook 15, 16GB, INR 58,990", score: 0.8 })),
  };
}

/** Messages of a typical successful run: one store tool call, then the final answer. */
export function storeRun(answer = "The MacBook Air costs INR 90,000 and is in stock.", { name = TOOL_NAMES.SEARCH_PRODUCT, output = MACBOOK_OUTPUT } = {}) {
  const request = toolRequest([name, { productName: output.name ?? "MacBook Air" }]);
  return [new HumanMessage("question"), request, toolResult(name, output, { toolCallId: request.tool_calls[0].id }), new AIMessage(answer)];
}

/** A comparison run: store lookup, one web search, then the answer. */
export function comparisonRun(answer, { urls = SOURCE_URLS, search = searchOutput(urls) } = {}) {
  const lookup = toolRequest([TOOL_NAMES.SEARCH_PRODUCT, { productName: "ASUS Vivobook" }]);
  const web = toolRequest([TOOL_NAMES.WEB_SEARCH, { query: "ASUS Vivobook price India" }]);
  return [
    new HumanMessage("question"),
    lookup,
    toolResult(TOOL_NAMES.SEARCH_PRODUCT, ASUS_OUTPUT, { toolCallId: lookup.tool_calls[0].id }),
    web,
    toolResult(TOOL_NAMES.WEB_SEARCH, search, { toolCallId: web.tool_calls[0].id }),
    new AIMessage(answer),
  ];
}

/** Messages of a run where the model answered without calling any tool. */
export function directRun(answer = "An operating system is the software that manages a computer's hardware and runs programs.") {
  return [new HumanMessage("question"), new AIMessage(answer)];
}

/** Logger that records lines instead of printing them. */
export function captureLogger() {
  const lines = [];
  const logger = createLogger({ info: (line) => lines.push(line), error: (line) => lines.push(line) });
  return { logger, lines };
}
