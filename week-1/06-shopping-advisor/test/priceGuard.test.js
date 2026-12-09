import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkPrices, collectBackedAmounts, extractAmounts } from "../src/advisor/priceGuard.js";
import { ASUS_OUTPUT, DELL_STOCK_OUTPUT, MACBOOK_OUTPUT, SOURCE_URLS } from "./helpers.js";

const texts = (text) => extractAmounts(text).map((amount) => amount.text);
const backed = collectBackedAmounts([MACBOOK_OUTPUT, ASUS_OUTPUT, DELL_STOCK_OUTPUT]);
const summary = ({ verified, external, unbacked }) => ({
  verified: verified.map(({ text }) => text),
  external: external.map(({ text }) => text),
  unbacked: unbacked.map(({ text }) => text),
});

describe("extractAmounts", () => {
  it("finds amounts with a currency mark, in any common format", () => {
    assert.deepEqual(texts("INR 55,000, ₹55000, Rs. 90,000.00, Rs.1500 and 3500 rupees."), ["INR 55,000", "₹55000", "Rs. 90,000.00", "Rs.1500", "3500 rupees"]);
  });

  it("treats plain numbers of 100 or more as amounts", () => {
    assert.deepEqual(texts("It costs 55,000 or 90000."), ["55,000", "90000"]);
  });

  it("ignores RAM, stock counts and other small numbers", () => {
    assert.deepEqual(texts("16GB RAM, 8 GB, 3 units, 5 in stock, 1 TB."), []);
  });

  it("ignores years and specifications with a unit", () => {
    assert.deepEqual(texts("The 2024 model has 512 GB storage, a 144 Hz screen, 300 nits and a 1000 dpi sensor."), []);
  });

  it("ignores model numbers and digits inside words", () => {
    assert.deepEqual(texts("Vivobook 15 X1504VA with an i5-1235U."), []);
  });

  it("finds percentages", () => {
    assert.deepEqual(extractAmounts("About 10% or 15 percent cheaper."), [
      { text: "10%", value: 10, kind: "percent" },
      { text: "15 percent", value: 15, kind: "percent" },
    ]);
  });
});

describe("collectBackedAmounts", () => {
  it("collects every number and the ready-made INR texts from store results", () => {
    assert.deepEqual(backed.labels, ["INR 90,000", "INR 55,000"]);
    assert.ok(backed.values.has(9_000_000));
    assert.ok(backed.values.has(5_500_000));
  });

  it("reads amounts inside longer text fields", () => {
    const { values, labels } = collectBackedAmounts([{ filters: { maxPriceText: "INR 60,000 or less (inclusive)" } }]);
    assert.ok(values.has(6_000_000));
    assert.deepEqual(labels, ["INR 60,000"]);
  });
});

describe("checkPrices", () => {
  it("accepts store prices the tools returned, whatever their formatting", () => {
    const result = checkPrices("The MacBook Air costs INR 90,000 (₹90000). The ASUS is Rs. 55,000.", backed);
    assert.deepEqual(summary(result), { verified: ["INR 90,000", "₹90000", "Rs. 55,000"], external: [], unbacked: [] });
  });

  it("rejects a store price no tool returned", () => {
    assert.deepEqual(summary(checkPrices("The MacBook Air costs INR 85,000.", backed)).unbacked, ["INR 85,000"]);
  });

  it("accepts an external price in a sentence that cites a retrieved link", () => {
    const text = `Store price: INR 55,000. Online it is listed at INR 58,990 (${SOURCE_URLS[0]}).`;
    assert.deepEqual(summary(checkPrices(text, backed, SOURCE_URLS)), { verified: ["INR 55,000"], external: ["INR 58,990"], unbacked: [] });
  });

  it("accepts a Markdown link and small URL formatting differences", () => {
    const text = "Another seller has it for INR 57,499 [here](https://SHOP.example.com/asus-vivobook-15/).";
    assert.deepEqual(summary(checkPrices(text, backed, SOURCE_URLS)).external, ["INR 57,499"]);
  });

  it("rejects an external price whose link is in another sentence", () => {
    const text = `Online it costs INR 58,990. Source: ${SOURCE_URLS[0]}`;
    assert.deepEqual(summary(checkPrices(text, backed, SOURCE_URLS)).unbacked, ["INR 58,990"]);
  });

  it("rejects an external price next to a link the search did not return", () => {
    const text = "Amazon has it for INR 52,000 (https://made-up.example.net/asus).";
    assert.deepEqual(summary(checkPrices(text, backed, SOURCE_URLS)).unbacked, ["INR 52,000"]);
  });

  it("rejects a total the model added up itself", () => {
    const text = "Together the ASUS Vivobook and MacBook Air cost INR 1,45,000.";
    assert.deepEqual(summary(checkPrices(text, backed)).unbacked, ["INR 1,45,000"]);
  });

  it("rejects a percentage unless it is attributed to a source", () => {
    assert.deepEqual(summary(checkPrices("That is 8% cheaper than online.", backed)).unbacked, ["8%"]);
    assert.deepEqual(summary(checkPrices(`A seller lists 8% off (${SOURCE_URLS[1]}).`, backed, SOURCE_URLS)).external, ["8%"]);
  });

  it("does not read digits inside a URL as amounts", () => {
    const text = "See https://shop.example.com/p/558990/2024 for details.";
    assert.deepEqual(checkPrices(text, backed, []).amounts, []);
  });

  it("passes text with no amounts", () => {
    assert.deepEqual(summary(checkPrices("An operating system manages the hardware.", backed)), { verified: [], external: [], unbacked: [] });
  });

  it("checks each list item as its own sentence", () => {
    const text = `- Store: INR 55,000\n- Online: INR 58,990 ${SOURCE_URLS[0]}\n- Elsewhere: INR 49,999`;
    assert.deepEqual(summary(checkPrices(text, backed, SOURCE_URLS)), { verified: ["INR 55,000"], external: ["INR 58,990"], unbacked: ["INR 49,999"] });
  });
});
