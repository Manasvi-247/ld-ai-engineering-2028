import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { AIMessage, fakeModel, HumanMessage, ToolMessage } from "langchain";
import { createApp } from "../src/app.js";
import { createAdvisor } from "../src/advisor/createAdvisor.js";
import { SEARCH_FAILED_NOTICE } from "../src/advisor/disclosures.js";
import { createAgentRunner, createShoppingAgent } from "../src/agent/createShoppingAgent.js";
import { SEARCH_LIMIT_MESSAGE, TOOL_LIMIT_MESSAGE } from "../src/agent/middleware.js";
import { products } from "../src/data/products.js";
import { createCustomTools } from "../src/tools/index.js";
import { createSearchTool } from "../src/tools/searchTool.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { captureLogger } from "./helpers.js";

/**
 * End-to-end tests of the real agent wiring (createAgent, the four custom
 * tools, TavilySearch, the middleware and every output guard) with a scripted
 * fake model and a fake Tavily API client, so no key or network is needed.
 */

const { SEARCH_PRODUCT, FILTER, STOCK, BUNDLE, WEB_SEARCH } = TOOL_NAMES;

const call = (name, args = {}) => ({ name, args });
const webSearch = (query) => call(WEB_SEARCH, { query });

function fakeTavily({ fail = false } = {}) {
  return {
    rawResults: mock.fn(async ({ query }) => {
      if (fail) {
        throw new Error("Search service returned HTTP 401.");
      }
      const slug = query.toLowerCase().replace(/\W+/g, "-");
      return { query, results: [{ url: `https://shop.example.com/${slug}`, title: query, content: "ASUS Vivobook 15 X1504, 16GB, INR 58,990", score: 0.9 }] };
    }),
  };
}

/** Tool results the model received in its latest turn, parsed. */
function lastToolResults(messages) {
  const results = [];
  for (let i = messages.length - 1; i >= 0 && ToolMessage.isInstance(messages[i]); i -= 1) {
    results.unshift(messages[i]);
  }
  return results.map((message) => ({ name: message.name, status: message.status, output: safeParse(message.content) }));
}

function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Builds the full app around the real agent and tools with the given fake model and Tavily client. */
function setup(model, tavily = fakeTavily(), { deadlineMs = 5000 } = {}) {
  const { logger, lines } = captureLogger();
  let toolClock = 0;
  const tools = [...createCustomTools({ logger, now: () => (toolClock += 1) }), createSearchTool({ apiWrapper: tavily })];
  const agent = createShoppingAgent({ model, tools });
  let clock = 0;
  const ask = createAdvisor({
    runAgent: createAgentRunner(agent),
    logger,
    deadlineMs,
    createId: () => "e2e1",
    now: () => (clock += 100),
  });
  return { app: createApp({ ask }), lines, tavily };
}

const post = (app, prompt) => request(app).post("/shopping/chat").send({ prompt });

describe("shopping agent (real createAgent and tools, fake model and Tavily)", () => {
  beforeEach(() => mock.method(console, "error", () => {}));
  afterEach(() => mock.restoreAll());

  it("answers a store price from one lookup and prints the live trace", async () => {
    const answer = "The MacBook Air costs INR 90,000 at our store and is in stock.";
    const model = fakeModel()
      .respondWithTools([call(SEARCH_PRODUCT, { productName: "MacBook Air" })])
      .respond((messages) => {
        const [result] = lastToolResults(messages);
        assert.deepEqual([result.output.priceText, result.output.purchasable], ["INR 90,000", true]);
        return new AIMessage(answer);
      });
    const { app, lines, tavily } = setup(model);

    const res = await post(app, "What is the price of the MacBook Air?");

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { response: answer });
    assert.equal(tavily.rawResults.mock.callCount(), 0, "no web search for a store question");
    assert.deepEqual(lines, [
      '[agent] e2e1 question: "What is the price of the MacBook Air?"',
      "[agent] e2e1 step 1 · model thinking…",
      "[agent] e2e1 step 1 · requested 1 tool call (0.1s)",
      '[tool]  e2e1 search_product {productName:"MacBook Air"} → MacBook Air INR 90,000 · in stock (3) (1ms)',
      "[agent] e2e1 step 2 · model thinking…",
      "[agent] e2e1 step 2 · final answer written (0.1s)",
      "[guard] e2e1 prices: 1 verified · stock: no out-of-stock product named · links: none",
      "[agent] e2e1 done in 0.6s · 1 tool call · 2 model calls",
    ]);
  });

  it("filters laptops at or under INR 60,000 and discloses the Dell's stock", async () => {
    const answer =
      "Laptops at or under INR 60,000:\n- Lenovo IdeaPad: INR 45,000, in stock\n- ASUS Vivobook: INR 55,000, in stock\n" +
      "- Dell Inspiron: INR 60,000, out of stock";
    const model = fakeModel()
      .respondWithTools([call(FILTER, { category: "laptop", maxPrice: 60000 })])
      .respond((messages) => {
        const [{ output }] = lastToolResults(messages);
        assert.deepEqual(output.products.map(({ name, purchasable }) => [name, purchasable]), [
          ["Lenovo IdeaPad", true],
          ["ASUS Vivobook", true],
          ["Dell Inspiron", false],
        ]);
        return new AIMessage(answer);
      });
    const { app, lines } = setup(model);

    const res = await post(app, "Which laptops are under or equal to INR 60,000?");

    assert.equal(res.body.response, answer);
    assert.ok(lines.includes('[tool]  e2e1 filter_products {category:"laptop",maxPrice:60000} → laptop ≤ INR 60,000 → 3 matches (2 in stock): Lenovo IdeaPad, ASUS Vivobook, Dell Inspiron (1ms)'));
    assert.ok(lines.includes("[guard] e2e1 prices: 4 verified · stock: Dell Inspiron disclosed as out of stock · links: none"));
  });

  it("says the Dell Inspiron is out of stock", async () => {
    const model = fakeModel()
      .respondWithTools([call(STOCK, { productName: "Dell Inspiron" })])
      .respond((messages) => {
        assert.equal(lastToolResults(messages)[0].output.purchasable, false);
        return new AIMessage("The Dell Inspiron is currently out of stock, so it cannot be purchased right now.");
      });
    const { app, lines } = setup(model);

    const res = await post(app, "Is the Dell Inspiron available?");

    assert.match(res.body.response, /out of stock/);
    assert.ok(lines.includes('[tool]  e2e1 check_stock {productName:"Dell Inspiron"} → Dell Inspiron out of stock (0 units) (1ms)'));
  });

  it("recommends the ASUS Vivobook for 16GB within INR 60,000", async () => {
    const model = fakeModel()
      .respondWithTools([call(FILTER, { category: "laptop", maxPrice: 60000, minRamGB: 16 })])
      .respond((messages) => {
        const { products: matches } = lastToolResults(messages)[0].output;
        assert.deepEqual(matches.filter((p) => p.purchasable).map((p) => p.name), ["ASUS Vivobook"]);
        return new AIMessage(
          "I recommend the ASUS Vivobook at INR 55,000 with 16GB RAM, and it is in stock. The Dell Inspiron also matches but is out of stock.",
        );
      });
    const { app, lines } = setup(model);

    const res = await post(app, "Recommend an available laptop with 16GB RAM within INR 60,000.");

    assert.match(res.body.response, /ASUS Vivobook/);
    assert.ok(lines.includes('[tool]  e2e1 filter_products {category:"laptop",maxPrice:60000,minRamGB:16} → laptop ≤ INR 60,000, ≥ 16GB → 2 matches (1 in stock): ASUS Vivobook, Dell Inspiron (1ms)'));
  });

  it("compares with online prices: store lookup and web search in parallel, real links kept", async () => {
    const url = "https://shop.example.com/asus-vivobook-16gb-price-india";
    const answer =
      `The store price of the ASUS Vivobook is INR 55,000 and it is in stock. One online listing shows INR 58,990 (${url}), ` +
      "but its exact configuration may differ, so this is not a like-for-like comparison.";
    const model = fakeModel()
      .respondWithTools([call(SEARCH_PRODUCT, { productName: "ASUS Vivobook" }), webSearch("ASUS Vivobook 16GB price India")])
      .respond((messages) => {
        const [store, web] = lastToolResults(messages);
        assert.equal(store.output.priceText, "INR 55,000");
        assert.equal(web.output.results[0].url, url);
        return new AIMessage(answer);
      });
    const { app, lines, tavily } = setup(model);

    const res = await post(app, "Compare the ASUS Vivobook price with online prices.");

    assert.equal(res.body.response, answer);
    assert.equal(tavily.rawResults.mock.callCount(), 1);
    const [params] = tavily.rawResults.mock.calls[0].arguments;
    assert.deepEqual([params.searchDepth, params.maxResults, params.timeRange, params.includeAnswer], ["basic", 5, "year", false]);
    assert.ok(lines.includes('[tool]  e2e1 tavily_search {query:"ASUS Vivobook 16GB price India"} → 1 result (0.1s)'));
    assert.ok(lines.includes("[guard] e2e1 prices: 1 verified, 1 external with link · stock: no out-of-stock product named · links: 1/1 verified"));
    assert.equal(lines.at(-1), "[agent] e2e1 done in 0.8s · 2 tool calls (1 web search) · 2 model calls");
  });

  it("uses several tools for a laptop and accessories within a budget, with the total from calculate_bundle", async () => {
    const answer =
      "Within INR 60,000 you could buy the ASUS Vivobook (INR 55,000), the Logitech Mouse (INR 1,500) and the Mechanical Keyboard " +
      "(INR 3,500): together INR 60,000, which fits your budget exactly, and all three are in stock.";
    const model = fakeModel()
      .respondWithTools([call(FILTER, { category: "laptop", maxPrice: 60000 }), call(FILTER, { category: "accessories" })])
      .respondWithTools([
        call(BUNDLE, {
          items: [{ productName: "ASUS Vivobook", quantity: 1 }, { productName: "Logitech Mouse", quantity: 1 }, { productName: "Mechanical Keyboard", quantity: 1 }],
          budget: 60000,
        }),
      ])
      .respond((messages) => {
        const [{ output }] = lastToolResults(messages);
        assert.deepEqual([output.totalText, output.fitsBudget, output.remainingText], ["INR 60,000", true, "INR 0"]);
        return new AIMessage(answer);
      });
    const { app, lines } = setup(model);

    const res = await post(app, "I need a laptop and accessories within INR 60,000. What should I buy?");

    assert.equal(res.body.response, answer);
    assert.ok(lines.includes("[agent] e2e1 step 1 · requested 2 tool calls (0.1s)"));
    assert.ok(lines.some((line) => line.includes("calculate_bundle") && line.includes("total INR 60,000 · fits INR 60,000 (remaining INR 0)")));
    assert.equal(lines.at(-1), "[agent] e2e1 done in 1.0s · 3 tool calls · 3 model calls");
  });

  it("answers a general question directly, with no tool call", async () => {
    const answer = "An operating system is the software that manages a computer's hardware and lets you run programs.";
    const model = fakeModel().respond(new AIMessage(answer));
    const { app, lines, tavily } = setup(model);

    const res = await post(app, "What is an operating system?");

    assert.equal(res.body.response, answer);
    assert.equal(tavily.rawResults.mock.callCount(), 0);
    assert.equal(lines.filter((line) => line.startsWith("[tool]")).length, 0);
    assert.equal(lines.at(-1), "[agent] e2e1 done in 0.3s · 0 tool calls · 1 model call");
  });

  it("bonus: prices a bundle against a budget", async () => {
    const model = fakeModel()
      .respondWithTools([
        call(BUNDLE, {
          items: [{ productName: "ASUS Vivobook", quantity: 1 }, { productName: "Logitech Mouse", quantity: 1 }, { productName: "Mechanical Keyboard", quantity: 1 }],
          budget: 60000,
        }),
      ])
      .respond(new AIMessage("Together they cost INR 60,000, which fits your INR 60,000 budget exactly, leaving INR 0."));
    const { app, lines } = setup(model);

    const res = await post(app, "What would an ASUS Vivobook, a Logitech Mouse and a Mechanical Keyboard cost together? My budget is INR 60,000.");

    assert.equal(res.status, 200);
    assert.ok(lines.includes("[guard] e2e1 prices: 3 verified · stock: no out-of-stock product named · links: none"));
  });

  it("resolves an alias in code", async () => {
    const model = fakeModel()
      .respondWithTools([call(STOCK, { productName: "mac air" })])
      .respond((messages) => {
        assert.equal(lastToolResults(messages)[0].output.name, "MacBook Air");
        return new AIMessage("Yes, the MacBook Air is in stock (3 units).");
      });
    const { app, lines } = setup(model);

    await post(app, "Is the mac air in stock?");

    assert.ok(lines.includes('[tool]  e2e1 check_stock {productName:"mac air"} → MacBook Air (alias "mac air") in stock (3 units) (1ms)'));
  });

  it("tells the model about a failed search and discloses it to the client", async () => {
    const model = fakeModel()
      .respondWithTools([call(SEARCH_PRODUCT, { productName: "ASUS Vivobook" }), webSearch("ASUS Vivobook price India")])
      .respond((messages) => {
        assert.match(lastToolResults(messages)[1].output.error, /HTTP 401/);
        return new AIMessage("The store price is INR 55,000. I could not retrieve external prices right now.");
      });
    const { app, lines } = setup(model, fakeTavily({ fail: true }));

    const res = await post(app, "Compare the ASUS Vivobook price with online prices.");

    assert.equal(res.status, 200);
    assert.ok(res.body.response.startsWith(SEARCH_FAILED_NOTICE));
    assert.ok(lines.includes('[tool]  e2e1 tavily_search {query:"ASUS Vivobook price India"} → failed: Search service returned HTTP 401. (0.1s)'));
    assert.ok(lines.includes("[guard] e2e1 search failure disclosed (1/1 search failed)"));
  });

  it("retries when the model presents the out-of-stock Dell as buyable", async () => {
    const model = fakeModel()
      .respondWithTools([call(FILTER, { category: "laptop", maxPrice: 60000, minRamGB: 16 })])
      .respond(new AIMessage("Both the ASUS Vivobook and the Dell Inspiron are great 16GB picks."))
      .respondWithTools([call(FILTER, { category: "laptop", maxPrice: 60000, minRamGB: 16 })])
      .respond((messages) => {
        assert.match(messages.find(HumanMessage.isInstance).content, /It mentioned Dell Inspiron without saying in the same sentence that it is out of stock/);
        return new AIMessage("The ASUS Vivobook is in stock. The Dell Inspiron is out of stock.");
      });
    const { app, lines } = setup(model);

    const res = await post(app, "Recommend a 16GB laptop within INR 60,000.");

    assert.equal(res.body.response, "The ASUS Vivobook is in stock. The Dell Inspiron is out of stock.");
    assert.ok(lines.includes("[guard] e2e1 Dell Inspiron named without an out-of-stock note → retrying once with a firmer instruction"));
    assert.equal(lines.at(-1), "[agent] e2e1 done in 1.1s · 2 tool calls · 4 model calls");
  });

  describe("limits", () => {
    it("allows two web searches per request and blocks the third without calling Tavily", async () => {
      const model = fakeModel()
        .respondWithTools([webSearch("a"), webSearch("b"), webSearch("c")])
        .respond((messages) => {
          assert.equal(lastToolResults(messages).filter(({ output }) => output === SEARCH_LIMIT_MESSAGE).length, 1);
          return new AIMessage("Online listings vary; see https://shop.example.com/a for one.");
        });
      const { app, lines, tavily } = setup(model);

      const res = await post(app, "Compare prices online for everything.");

      assert.equal(res.status, 200);
      assert.equal(tavily.rawResults.mock.callCount(), 2);
      assert.ok(lines.includes('[tool]  e2e1 tavily_search {query:"c"} → blocked, limit of 2 web searches reached'));
      assert.equal(lines.at(-1), "[agent] e2e1 done in 1.0s · 2 tool calls (2 web searches) (+1 blocked) · 2 model calls");
    });

    it("blocks tool calls over the per-request budget and still answers", async () => {
      const five = ["MacBook Air", "ASUS Vivobook", "Lenovo IdeaPad", "Dell Inspiron", "mouse"].map((name) => call(STOCK, { productName: name }));
      const model = fakeModel()
        .respondWithTools(five)
        .respondWithTools(five)
        .respond((messages) => {
          assert.equal(lastToolResults(messages).filter(({ output }) => output === TOOL_LIMIT_MESSAGE).length, 2);
          return new AIMessage("The MacBook Air is in stock.");
        });
      const { app, lines } = setup(model);

      const res = await post(app, "Check everything.");

      assert.equal(res.status, 200);
      assert.equal(lines.filter((line) => line.endsWith("→ blocked, limit of 8 tool calls reached")).length, 2);
      assert.equal(lines.at(-1), "[agent] e2e1 done in 1.7s · 8 tool calls (+2 blocked) · 3 model calls");
    });

    it("stops a run that exceeds the model-call limit and returns 502", async () => {
      const model = fakeModel();
      for (let i = 0; i < 10; i += 1) {
        model.respondWithTools([call(STOCK, { productName: "mouse" })]);
      }
      const { app, lines } = setup(model);

      const res = await post(app, "Loop forever");

      assert.equal(res.status, 502);
      assert.equal(model.callCount, 6);
      assert.ok(lines.some((line) => line.startsWith("[error] e2e1") && /Model call limits exceeded/.test(line)));
    });

    it("reports invalid tool arguments to the model instead of crashing", async () => {
      const model = fakeModel()
        .respondWithTools([call(FILTER, { category: "laptop", minRamGB: 7.5 })])
        .respond((messages) => {
          assert.equal(lastToolResults(messages)[0].status, "error");
          return new AIMessage("Please give the RAM as a whole number of GB.");
        });
      const { app, lines } = setup(model);

      const res = await post(app, "Laptops with 7.5GB RAM?");

      assert.equal(res.status, 200);
      assert.ok(lines.includes('[tool]  e2e1 filter_products {category:"laptop",minRamGB:7.5} → rejected: invalid arguments'));
    });

    it("never changes the catalogue", async () => {
      const before = structuredClone(products);
      const model = fakeModel()
        .respondWithTools([call(BUNDLE, { items: [{ productName: "MacBook Air", quantity: 3 }] }), call(STOCK, { productName: "dell" })])
        .respond(new AIMessage("Three MacBook Air units cost INR 2,70,000. The Dell Inspiron is out of stock."));
      const { app } = setup(model);
      await post(app, "Three MacBooks and the Dell?");
      assert.deepEqual(products, before);
    });
  });
});
