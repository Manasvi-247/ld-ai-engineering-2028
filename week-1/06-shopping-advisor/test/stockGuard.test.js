import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { splitSentences } from "../src/advisor/sentences.js";
import { hasComparisonIntent } from "../src/advisor/searchIntent.js";
import { checkStockDisclosure, OUT_OF_STOCK_PATTERN, outOfStockTerms, stockCorrection } from "../src/advisor/stockGuard.js";
import { products } from "../src/data/products.js";

const outOfStock = outOfStockTerms(products);
const check = (text) => checkStockDisclosure(text, outOfStock);

describe("splitSentences", () => {
  it("splits on sentence punctuation and line breaks", () => {
    assert.deepEqual(splitSentences("One. Two! Three?\n- Four\n\n- Five"), ["One.", "Two!", "Three?", "- Four", "- Five"]);
  });

  it("does not split after Rs. or vs.", () => {
    assert.deepEqual(splitSentences("It is Rs. 55,000 vs. Rs. 58,990 online. Next."), ["It is Rs. 55,000 vs. Rs. 58,990 online.", "Next."]);
  });

  it("does not split inside numbers or URLs", () => {
    assert.deepEqual(splitSentences("INR 55,000.00 at https://a.example.com/x.y today."), ["INR 55,000.00 at https://a.example.com/x.y today."]);
  });
});

describe("outOfStockTerms", () => {
  it("lists the Dell Inspiron (stock 0) with its name and aliases", () => {
    assert.deepEqual(outOfStock, [{ name: "Dell Inspiron", terms: ["dell inspiron", "dell", "inspiron"] }]);
  });

  it("follows the data", () => {
    assert.deepEqual(outOfStockTerms([{ name: "Pixel Tablet", stock: 0 }, { name: "Other", stock: 1 }], {}), [{ name: "Pixel Tablet", terms: ["pixel tablet"] }]);
  });
});

describe("OUT_OF_STOCK_PATTERN", () => {
  it("recognises the ways an answer says a product cannot be bought now", () => {
    for (const phrase of [
      "out of stock",
      "Out-of-stock",
      "currently unavailable",
      "not available",
      "is not currently available",
      "isn't available",
      "not in stock",
      "aren't in stock",
      "0 units",
      "zero units",
      "sold out",
    ]) {
      assert.ok(OUT_OF_STOCK_PATTERN.test(phrase), phrase);
    }
  });

  it("does not treat availability as a disclosure", () => {
    for (const phrase of ["available now", "in stock", "5 units", "10 units left", "stock up"]) {
      assert.equal(OUT_OF_STOCK_PATTERN.test(phrase), false, phrase);
    }
  });
});

describe("checkStockDisclosure", () => {
  it("passes when every sentence naming the Dell says it is out of stock", () => {
    const result = check("The ASUS Vivobook is in stock. The Dell Inspiron also fits but is out of stock.");
    assert.deepEqual(result, { mentioned: ["Dell Inspiron"], violations: [] });
  });

  it("flags a sentence that names the Dell without the disclosure", () => {
    const result = check("Lenovo, ASUS and Dell are within your budget. The Dell Inspiron is out of stock.");
    assert.deepEqual(result, { mentioned: ["Dell Inspiron"], violations: ["Dell Inspiron"] });
  });

  it("flags the Dell presented as buyable", () => {
    assert.deepEqual(check("I recommend the Dell Inspiron at INR 60,000.").violations, ["Dell Inspiron"]);
  });

  it("matches aliases as whole words only", () => {
    assert.deepEqual(check("The Inspiron is a good choice.").violations, ["Dell Inspiron"]);
    assert.deepEqual(check("Dellwood and inspirational are not product names.").mentioned, []);
  });

  it("ignores product words inside links", () => {
    assert.deepEqual(check("See https://www.dell.com/en-in/inspiron for specs of other laptops.").mentioned, []);
  });

  it("checks each list item on its own", () => {
    const text = "- ASUS Vivobook: INR 55,000, in stock\n- Dell Inspiron: INR 60,000, out of stock";
    assert.deepEqual(check(text).violations, []);
  });

  it("passes text that names no out-of-stock product", () => {
    assert.deepEqual(check("An operating system manages the hardware."), { mentioned: [], violations: [] });
  });
});

describe("stockCorrection", () => {
  it("is a deterministic sentence that itself passes the guard", () => {
    const line = stockCorrection("Dell Inspiron");
    assert.equal(line, "Note: Dell Inspiron is currently out of stock and cannot be purchased right now.");
    assert.deepEqual(check(line).violations, []);
  });
});

describe("hasComparisonIntent", () => {
  it("recognises comparison and market-research questions", () => {
    for (const prompt of [
      "Compare the ASUS Vivobook price with online prices.",
      "Is it cheaper elsewhere?",
      "What does Amazon charge?",
      "Check Flipkart",
      "What is the market price?",
      "Do other stores sell it for less?",
      "comparing prices",
    ]) {
      assert.ok(hasComparisonIntent(prompt), prompt);
    }
  });

  it("does not flag store-only questions", () => {
    for (const prompt of ["What is the price of the MacBook Air?", "Is the Dell Inspiron available?", "Which laptops are under INR 60,000?"]) {
      assert.equal(hasComparisonIntent(prompt), false, prompt);
    }
  });
});
