import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ToolInputParsingException } from "@langchain/core/tools";
import { products } from "../src/data/products.js";
import { createCustomTools } from "../src/tools/index.js";
import { TOOL_NAMES } from "../src/tools/toolNames.js";
import { captureLogger } from "./helpers.js";

const { SEARCH_PRODUCT, FILTER, STOCK, BUNDLE } = TOOL_NAMES;

function setup() {
  const { logger, lines } = captureLogger();
  let clock = 0;
  const tools = createCustomTools({ logger, now: () => (clock += 2) });
  const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
  const invoke = async (name, input) => JSON.parse(await byName[name].invoke(input));
  return { tools, byName, invoke, lines };
}

describe("tool definitions", () => {
  it("registers four custom tools with distinct names, in a fixed order", () => {
    assert.deepEqual(setup().tools.map((tool) => tool.name), ["search_product", "filter_products", "check_stock", "calculate_bundle"]);
  });

  it("descriptions distinguish exact lookup, filtering, availability and totals", () => {
    const { byName } = setup();
    assert.match(byName[SEARCH_PRODUCT].description, /^Exact lookup of ONE named product/);
    assert.match(byName[FILTER].description, /^Filters the store catalogue by category/);
    assert.match(byName[FILTER].description, /inclusive/);
    assert.match(byName[FILTER].description, /INCLUDING out-of-stock ones/);
    assert.match(byName[STOCK].description, /^Availability check for ONE named product/);
    assert.match(byName[BUNDLE].description, /Never add prices yourself/);
  });

  it("describes every schema field, including the nested bundle item fields", () => {
    const { tools, byName } = setup();
    for (const tool of tools) {
      for (const [field, schema] of Object.entries(tool.schema.shape)) {
        assert.ok(schema.description?.length > 10, `${tool.name}.${field} has no description`);
      }
    }
    const itemShape = byName[BUNDLE].schema.shape.items.element.shape;
    for (const [field, schema] of Object.entries(itemShape)) {
      assert.ok(schema.description?.length > 10, `calculate_bundle.items.${field} has no description`);
    }
  });

  it("keeps prices and stock out of the tool metadata", () => {
    const metadata = setup().tools.map((tool) => tool.description + JSON.stringify(tool.schema.shape)).join(" ");
    for (const product of products) {
      for (const form of [String(product.price), product.price.toLocaleString("en-IN")]) {
        assert.equal(metadata.includes(form), false, form);
      }
    }
  });
});

describe("search_product", () => {
  it("returns the store facts with ready-made text and explicit availability flags", async () => {
    assert.deepEqual(await setup().invoke(SEARCH_PRODUCT, { productName: "MacBook Air" }), {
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
  });

  it("resolves an alias and says what was asked for", async () => {
    const output = await setup().invoke(SEARCH_PRODUCT, { productName: "mac air" });
    assert.deepEqual([output.name, output.requestedName, output.priceText], ["MacBook Air", "mac air", "INR 90,000"]);
  });

  it("marks an out-of-stock product as not purchasable", async () => {
    const output = await setup().invoke(SEARCH_PRODUCT, { productName: "Dell Inspiron" });
    assert.deepEqual([output.stock, output.inStock, output.purchasable, output.availability], [0, false, false, "Out of stock: cannot be purchased right now"]);
  });

  it("says RAM is not applicable for an accessory", async () => {
    assert.equal((await setup().invoke(SEARCH_PRODUCT, { productName: "mouse" })).ram, "not applicable");
  });

  it("returns not found with the known products and no price", async () => {
    const output = await setup().invoke(SEARCH_PRODUCT, { productName: "iPad" });
    assert.deepEqual([output.found, output.ambiguous, output.requestedName], [false, false, "iPad"]);
    assert.match(output.message, /does not sell a product with this name/);
    assert.equal(output.knownProducts.length, 6);
    assert.equal("price" in output, false);
  });

  it("returns ambiguous with the candidates", async () => {
    const output = await setup().invoke(SEARCH_PRODUCT, { productName: "laptop" });
    assert.deepEqual([output.found, output.ambiguous, output.candidates.length], [false, true, 4]);
    assert.match(output.message, /Ask the user which one they mean/);
  });

  it("returns an error result for a blank name", async () => {
    assert.deepEqual(await setup().invoke(SEARCH_PRODUCT, { productName: "  " }), { error: "productName must not be blank." });
  });
});

describe("filter_products", () => {
  it("laptops at or under INR 60,000: Lenovo, ASUS and Dell, with stock disclosed", async () => {
    const output = await setup().invoke(FILTER, { category: "laptop", maxPrice: 60000 });
    assert.deepEqual(output.filters, { maxPrice: 60000, maxPriceText: "INR 60,000 or less (inclusive)" });
    assert.deepEqual(
      output.products.map(({ name, priceText, stock, purchasable }) => [name, priceText, stock, purchasable]),
      [["Lenovo IdeaPad", "INR 45,000", 8, true], ["ASUS Vivobook", "INR 55,000", 5, true], ["Dell Inspiron", "INR 60,000", 0, false]],
    );
    assert.deepEqual([output.count, output.inStockCount], [3, 2]);
    assert.match(output.note, /purchasable false are out of stock/);
  });

  it("16GB within INR 60,000: ASUS is the only purchasable one", async () => {
    const output = await setup().invoke(FILTER, { category: "laptops", maxPrice: 60000, minRamGB: 16 });
    assert.deepEqual(output.products.filter((p) => p.purchasable).map((p) => p.name), ["ASUS Vivobook"]);
    assert.deepEqual(output.filters, { maxPrice: 60000, maxPriceText: "INR 60,000 or less (inclusive)", minRamGB: 16 });
  });

  it("explains accessories excluded by a RAM requirement", async () => {
    const output = await setup().invoke(FILTER, { category: "accessories", minRamGB: 8 });
    assert.deepEqual([output.count, output.excludedWithoutRam], [0, ["Logitech Mouse", "Mechanical Keyboard"]]);
    assert.match(output.message, /No products in this category match/);
  });

  it("returns not found for an unknown category", async () => {
    const output = await setup().invoke(FILTER, { category: "phones" });
    assert.deepEqual([output.found, output.knownCategories], [false, ["laptop", "accessories"]]);
  });

  it("returns an error result for a value zod allows but the business rules do not", async () => {
    assert.deepEqual(await setup().invoke(FILTER, { category: " - " }), { error: "category must not be blank." });
  });
});

describe("check_stock", () => {
  it("Dell Inspiron is out of stock", async () => {
    assert.deepEqual(await setup().invoke(STOCK, { productName: "Dell Inspiron" }), {
      found: true,
      source: "store catalogue",
      name: "Dell Inspiron",
      category: "laptop",
      stock: 0,
      inStock: false,
      purchasable: false,
      availability: "Out of stock: cannot be purchased right now",
    });
  });

  it("answers availability only, without a price", async () => {
    const output = await setup().invoke(STOCK, { productName: "mac air" });
    assert.deepEqual([output.name, output.inStock, output.availability, output.requestedName], ["MacBook Air", true, "In stock (3 units)", "mac air"]);
    assert.equal("price" in output, false);
  });

  it("uses the singular for one unit", async () => {
    const tools = createCustomTools({
      products: [{ id: 1, name: "Pixel Tablet", category: "tablet", price: 1, stock: 1 }],
      aliases: {},
      logger: captureLogger().logger,
    });
    const stock = tools.find((tool) => tool.name === STOCK);
    assert.equal(JSON.parse(await stock.invoke({ productName: "pixel tablet" })).availability, "In stock (1 unit)");
  });
});

describe("calculate_bundle (bonus)", () => {
  it("ASUS + mouse + keyboard = INR 60,000, fits a 60,000 budget exactly", async () => {
    const output = await setup().invoke(BUNDLE, {
      items: [{ productName: "ASUS Vivobook", quantity: 1 }, { productName: "Logitech Mouse", quantity: 1 }, { productName: "Mechanical Keyboard", quantity: 1 }],
      budget: 60000,
    });
    assert.deepEqual(output.lines.map(({ name, subtotalText }) => `${name} ${subtotalText}`), [
      "ASUS Vivobook INR 55,000",
      "Logitech Mouse INR 1,500",
      "Mechanical Keyboard INR 3,500",
    ]);
    assert.deepEqual([output.totalText, output.budgetText, output.fitsBudget, output.remainingText], ["INR 60,000", "INR 60,000", true, "INR 0"]);
    assert.equal(output.allAvailable, true);
  });

  it("flags not enough stock and reports how far over budget", async () => {
    const output = await setup().invoke(BUNDLE, { items: [{ productName: "macbook", quantity: 4 }], budget: 100000 });
    assert.deepEqual([output.allAvailable, output.unavailable, output.fitsBudget, output.overByText], [false, ["MacBook Air"], false, "INR 2,60,000"]);
    assert.match(output.unavailableNote, /cannot be bought as listed/);
  });

  it("returns an error result listing unknown products", async () => {
    const output = await setup().invoke(BUNDLE, { items: [{ productName: "iPad", quantity: 1 }, { productName: "mouse", quantity: 1 }] });
    assert.deepEqual(output, { error: 'Not in the store catalogue: "iPad". No total was calculated.' });
  });
});

describe("invalid arguments (zod rejects, the callback never runs)", () => {
  for (const [name, input] of [
    [SEARCH_PRODUCT, {}],
    [SEARCH_PRODUCT, { productName: 42 }],
    [FILTER, { maxPrice: 60000 }],
    [FILTER, { category: "laptop", maxPrice: -1 }],
    [FILTER, { category: "laptop", maxPrice: "60000" }],
    [FILTER, { category: "laptop", minRamGB: 7.5 }],
    [FILTER, { category: "laptop", minRamGB: 0 }],
    [FILTER, { category: "laptop", minRamGB: 512 }],
    [STOCK, { productName: null }],
    [BUNDLE, { items: [] }],
    [BUNDLE, { items: [{ productName: "mouse", quantity: 0 }] }],
    [BUNDLE, { items: [{ productName: "mouse", quantity: 11 }] }],
    [BUNDLE, { items: [{ productName: "mouse", quantity: 1.5 }] }],
    [BUNDLE, { items: [{ productName: "mouse" }] }],
    [BUNDLE, { items: [{ productName: "mouse", quantity: 1 }], budget: -100 }],
  ]) {
    it(`rejects ${name} ${JSON.stringify(input)}`, async () => {
      const { byName, lines } = setup();
      await assert.rejects(byName[name].invoke(input), ToolInputParsingException);
      assert.deepEqual(lines, []);
    });
  }
});

describe("read-only", () => {
  it("no tool changes the catalogue", async () => {
    const before = structuredClone(products);
    const { invoke } = setup();
    await invoke(SEARCH_PRODUCT, { productName: "MacBook Air" });
    await invoke(FILTER, { category: "laptop", maxPrice: 60000, minRamGB: 16 });
    await invoke(STOCK, { productName: "Dell Inspiron" });
    await invoke(BUNDLE, { items: [{ productName: "MacBook Air", quantity: 3 }], budget: 1 });
    assert.deepEqual(products, before);
  });
});

describe("execution log", () => {
  it("logs every real execution with input, outcome and timing", async () => {
    const { invoke, lines } = setup();
    await invoke(SEARCH_PRODUCT, { productName: "MacBook Air" });
    await invoke(SEARCH_PRODUCT, { productName: "mac air" });
    await invoke(SEARCH_PRODUCT, { productName: "laptop" });
    await invoke(SEARCH_PRODUCT, { productName: "iPad" });
    await invoke(FILTER, { category: "laptop", maxPrice: 60000 });
    await invoke(FILTER, { category: "laptop", maxPrice: 60000, minRamGB: 16 });
    await invoke(FILTER, { category: "phones" });
    await invoke(STOCK, { productName: "Dell Inspiron" });
    await invoke(BUNDLE, { items: [{ productName: "asus", quantity: 1 }, { productName: "mouse", quantity: 1 }, { productName: "keyboard", quantity: 1 }], budget: 60000 });
    await invoke(BUNDLE, { items: [{ productName: "iPad", quantity: 1 }] });
    assert.deepEqual(lines, [
      '[tool]  direct search_product {productName:"MacBook Air"} → MacBook Air INR 90,000 · in stock (3) (2ms)',
      '[tool]  direct search_product {productName:"mac air"} → MacBook Air (alias "mac air") INR 90,000 · in stock (3) (2ms)',
      '[tool]  direct search_product {productName:"laptop"} → ambiguous: 4 candidates (2ms)',
      '[tool]  direct search_product {productName:"iPad"} → not found (2ms)',
      '[tool]  direct filter_products {category:"laptop",maxPrice:60000} → laptop ≤ INR 60,000 → 3 matches (2 in stock): Lenovo IdeaPad, ASUS Vivobook, Dell Inspiron (2ms)',
      '[tool]  direct filter_products {category:"laptop",maxPrice:60000,minRamGB:16} → laptop ≤ INR 60,000, ≥ 16GB → 2 matches (1 in stock): ASUS Vivobook, Dell Inspiron (2ms)',
      '[tool]  direct filter_products {category:"phones"} → unknown category (2ms)',
      '[tool]  direct check_stock {productName:"Dell Inspiron"} → Dell Inspiron out of stock (0 units) (2ms)',
      '[tool]  direct calculate_bundle {items:[{"productName":"asus","quantity":1},{"productName":"mouse","quantity":1},{"productName":"keyboard","quantity":1}],budget:60000} → 3 lines · total INR 60,000 · fits INR 60,000 (remaining INR 0) (2ms)',
      '[tool]  direct calculate_bundle {items:[{"productName":"iPad","quantity":1}]} → invalid: Not in the store catalogue: "iPad". No total was calculated. (2ms)',
    ]);
  });

  it("uses the request id and logger from the agent run context when present", async () => {
    const run = captureLogger();
    const { byName, lines } = setup();
    await byName[STOCK].invoke({ productName: "dell" }, { context: { trace: { id: "ab12", logger: run.logger } } });
    assert.deepEqual(lines, []);
    assert.deepEqual(run.lines, ['[tool]  ab12 check_stock {productName:"dell"} → Dell Inspiron (alias "dell") out of stock (0 units) (2ms)']);
  });
});
