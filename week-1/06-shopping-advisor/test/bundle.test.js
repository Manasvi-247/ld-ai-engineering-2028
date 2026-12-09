import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateBundle } from "../src/catalogue/bundle.js";
import { products } from "../src/data/products.js";

const item = (productName, quantity = 1) => ({ productName, quantity });

describe("calculateBundle (bonus)", () => {
  it("ASUS 55,000 + Mouse 1,500 + Keyboard 3,500 = 60,000 fits a 60,000 budget exactly", () => {
    const result = calculateBundle({ items: [item("ASUS Vivobook"), item("Logitech Mouse"), item("Mechanical Keyboard")], budget: 60000 });
    assert.deepEqual(result.lines.map(({ name, subtotal }) => [name, subtotal]), [
      ["ASUS Vivobook", 55000],
      ["Logitech Mouse", 1500],
      ["Mechanical Keyboard", 3500],
    ]);
    assert.equal(result.total, 60000);
    assert.equal(result.fitsBudget, true);
    assert.equal(result.remaining, 0);
    assert.equal("overBy" in result, false);
    assert.equal(result.allAvailable, true);
  });

  it("reports how far over budget a bundle is", () => {
    const result = calculateBundle({ items: [item("MacBook Air"), item("mouse")], budget: 60000 });
    assert.deepEqual([result.total, result.fitsBudget, result.overBy, "remaining" in result], [91500, false, 31500, false]);
  });

  it("multiplies by quantity and accepts aliases", () => {
    const result = calculateBundle({ items: [item("mouse", 3), item("keyboard", 2)] });
    assert.deepEqual(result.lines.map(({ name, quantity, subtotal }) => [name, quantity, subtotal]), [
      ["Logitech Mouse", 3, 4500],
      ["Mechanical Keyboard", 2, 7000],
    ]);
    assert.equal(result.total, 11500);
    assert.equal("fitsBudget" in result, false, "no budget, no budget fields");
  });

  it("flags a quantity beyond the stock", () => {
    const result = calculateBundle({ items: [item("MacBook Air", 4), item("mouse")] });
    assert.deepEqual(result.lines.map(({ name, stock, enoughStock }) => [name, stock, enoughStock]), [
      ["MacBook Air", 3, false],
      ["Logitech Mouse", 20, true],
    ]);
    assert.equal(result.allAvailable, false);
    assert.deepEqual(result.unavailable, ["MacBook Air"]);
  });

  it("flags an out-of-stock product", () => {
    const result = calculateBundle({ items: [item("Dell Inspiron")], budget: 60000 });
    assert.deepEqual([result.allAvailable, result.unavailable, result.fitsBudget], [false, ["Dell Inspiron"], true]);
  });

  it("merges the same product named twice into one line", () => {
    const result = calculateBundle({ items: [item("mouse"), item("Logitech Mouse", 2)] });
    assert.deepEqual(result.lines.map(({ name, quantity }) => [name, quantity]), [["Logitech Mouse", 3]]);
    assert.equal(result.total, 4500);
  });

  it("rejects unknown products, listing every one, and computes no total", () => {
    assert.throws(
      () => calculateBundle({ items: [item("ASUS Vivobook"), item("iPad"), item("Monitor")] }),
      (error) => error instanceof RangeError && error.message === 'Not in the store catalogue: "iPad", "Monitor". No total was calculated.',
    );
  });

  it("rejects an ambiguous name with its candidates", () => {
    assert.throws(
      () => calculateBundle({ items: [item("laptop"), item("iPad")] }),
      /Not in the store catalogue: "iPad"\. Ambiguous, name one product: "laptop" \(matches Lenovo IdeaPad, ASUS Vivobook, MacBook Air, Dell Inspiron\)\./,
    );
  });

  for (const [label, input, pattern] of [
    ["an empty list", { items: [] }, /items must list 1 to 10 products/],
    ["too many lines", { items: Array.from({ length: 11 }, () => item("mouse")) }, /items must list 1 to 10/],
    ["a missing list", {}, /items must list/],
    ["quantity 0", { items: [item("mouse", 0)] }, /quantity for "Logitech Mouse" must be a whole number from 1 to 10/],
    ["a fractional quantity", { items: [item("mouse", 1.5)] }, /whole number/],
    ["quantity 11", { items: [item("mouse", 11)] }, /from 1 to 10/],
    ["a negative budget", { items: [item("mouse")], budget: -5 }, /budget must not be negative/],
    ["an infinite budget", { items: [item("mouse")], budget: Infinity }, /budget must be a finite number/],
  ]) {
    it(`rejects ${label}`, () => {
      assert.throws(() => calculateBundle(input), (error) => error instanceof RangeError && pattern.test(error.message));
    });
  }

  it("accepts a budget of 0 (nothing fits)", () => {
    const result = calculateBundle({ items: [item("mouse")], budget: 0 });
    assert.deepEqual([result.fitsBudget, result.overBy], [false, 1500]);
  });

  it("never changes the catalogue", () => {
    const before = structuredClone(products);
    calculateBundle({ items: [item("MacBook Air", 3)], budget: 1 });
    assert.deepEqual(products, before);
  });
});
