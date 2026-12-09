import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { listOf, RETRIEVED_SOURCES_NOTE, unverifiedResponse, verifiedSummary } from "../src/advisor/disclosures.js";
import { checkPrices, collectBackedAmounts } from "../src/advisor/priceGuard.js";
import { checkStockDisclosure, outOfStockTerms } from "../src/advisor/stockGuard.js";
import { products } from "../src/data/products.js";
import { createCustomTools } from "../src/tools/index.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { captureLogger, SOURCE_URLS } from "./helpers.js";

const { SEARCH_PRODUCT, FILTER, STOCK, BUNDLE } = TOOL_NAMES;
const tools = Object.fromEntries(createCustomTools({ logger: captureLogger().logger }).map((tool) => [tool.name, tool]));
const result = async (name, input) => ({ name, output: JSON.parse(await tools[name].invoke(input)) });

/** Real store results for every tool and outcome. */
async function allResults() {
  return Promise.all([
    result(SEARCH_PRODUCT, { productName: "MacBook Air" }),
    result(SEARCH_PRODUCT, { productName: "mouse" }),
    result(SEARCH_PRODUCT, { productName: "Dell Inspiron" }),
    result(SEARCH_PRODUCT, { productName: "iPad" }),
    result(SEARCH_PRODUCT, { productName: "laptop" }),
    result(FILTER, { category: "laptop", maxPrice: 60000, minRamGB: 16 }),
    result(FILTER, { category: "accessories", minRamGB: 8 }),
    result(FILTER, { category: "phones" }),
    result(STOCK, { productName: "dell" }),
    result(STOCK, { productName: "mac air" }),
    result(BUNDLE, { items: [{ productName: "asus", quantity: 1 }, { productName: "mouse", quantity: 1 }, { productName: "keyboard", quantity: 1 }], budget: 60000 }),
    result(BUNDLE, { items: [{ productName: "Dell Inspiron", quantity: 1 }, { productName: "MacBook Air", quantity: 4 }], budget: 100000 }),
  ]);
}

describe("listOf", () => {
  it("joins with commas and 'and'", () => {
    assert.equal(listOf(["a"]), "a");
    assert.equal(listOf(["a", "b", "c"]), "a, b and c");
  });
});

describe("verifiedSummary", () => {
  it("describes each store result in plain sentences", async () => {
    const [macbook, , dell, ipad, laptop, filter, , , dellStock, , bundle] = await allResults();
    assert.equal(
      verifiedSummary([macbook, dell, ipad, laptop]),
      "Here is what I could verify in the store catalogue. MacBook Air: store price INR 90,000, 16GB RAM, in stock (3 units). " +
        "Dell Inspiron: store price INR 60,000, 16GB RAM, out of stock, so it cannot be purchased right now. " +
        'The store does not sell a product called "iPad". "laptop" matches 4 products, so please name the one you mean.',
    );
    assert.equal(
      verifiedSummary([filter, dellStock]),
      "Here is what I could verify in the store catalogue. Store laptop products at or under INR 60,000 with at least 16GB RAM: " +
        "ASUS Vivobook: INR 55,000, in stock (5 units). Dell Inspiron: INR 60,000, out of stock, so it cannot be purchased right now. " +
        "Dell Inspiron is out of stock, so it cannot be purchased right now.",
    );
    assert.equal(
      verifiedSummary([bundle]),
      "Here is what I could verify in the store catalogue. Bundle at store prices: ASUS Vivobook × 1 (INR 55,000), Logitech Mouse × 1 (INR 1,500) " +
        "and Mechanical Keyboard × 1 (INR 3,500), total INR 60,000. It fits your INR 60,000 budget, leaving INR 0.",
    );
  });

  it("describes stock shortfalls in a bundle", async () => {
    const results = await allResults();
    assert.match(
      verifiedSummary([results[11]]),
      /Dell Inspiron × 1 \(INR 60,000, out of stock\) and MacBook Air × 4 \(INR 3,60,000, only 3 in stock\), total INR 4,20,000\. It is INR 3,20,000 over your INR 1,00,000 budget\. The bundle cannot be bought as listed right now\.$/,
    );
  });

  it("removes duplicate sentences", async () => {
    const [macbook] = await allResults();
    assert.equal(verifiedSummary([macbook, macbook]).match(/MacBook Air/g).length, 1);
  });

  it("lists the retrieved links without any external figure", async () => {
    const [macbook] = await allResults();
    const text = verifiedSummary([macbook], SOURCE_URLS);
    assert.ok(text.includes(RETRIEVED_SOURCES_NOTE));
    assert.ok(text.endsWith(`- ${SOURCE_URLS[0]}\n- ${SOURCE_URLS[1]}`));
  });

  it("always passes the price and stock guards", async () => {
    const results = await allResults();
    const text = verifiedSummary(results, SOURCE_URLS);
    const backed = collectBackedAmounts(results.map(({ output }) => output));
    assert.deepEqual(checkPrices(text, backed).unbacked, []);
    assert.deepEqual(checkStockDisclosure(text, outOfStockTerms(products)).violations, []);
  });
});

describe("unverifiedResponse", () => {
  it("states no figures and names no product", () => {
    const text = unverifiedResponse();
    assert.doesNotMatch(text, /\d/);
    assert.equal(products.some((product) => text.includes(product.name)), false);
  });
});
