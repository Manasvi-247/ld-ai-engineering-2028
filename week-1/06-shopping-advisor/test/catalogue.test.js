import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildProductIndex,
  checkStock,
  createProductFinder,
  filterProducts,
  findProduct,
  isInStock,
  normaliseName,
  parseRamGB,
  resolveCategory,
} from "../src/catalogue/catalogue.js";
import { PRODUCT_ALIASES } from "../src/catalogue/productAliases.js";
import { products } from "../src/data/products.js";

const names = (result) => result.matches.map((match) => match.name);

describe("starter data", () => {
  it("is copied verbatim from the brief", () => {
    assert.deepEqual(products, [
      { id: 1, name: "Lenovo IdeaPad", category: "laptop", price: 45000, stock: 8, ram: "8GB" },
      { id: 2, name: "ASUS Vivobook", category: "laptop", price: 55000, stock: 5, ram: "16GB" },
      { id: 3, name: "MacBook Air", category: "laptop", price: 90000, stock: 3, ram: "16GB" },
      { id: 4, name: "Dell Inspiron", category: "laptop", price: 60000, stock: 0, ram: "16GB" },
      { id: 5, name: "Logitech Mouse", category: "accessories", price: 1500, stock: 20 },
      { id: 6, name: "Mechanical Keyboard", category: "accessories", price: 3500, stock: 12 },
    ]);
  });

  it("is frozen, array and records", () => {
    assert.ok(Object.isFrozen(products));
    assert.ok(products.every(Object.isFrozen));
  });
});

describe("normaliseName", () => {
  it("lower-cases and collapses punctuation and spaces", () => {
    assert.equal(normaliseName("  MacBook-Air "), "macbook air");
    assert.equal(normaliseName("ASUS   Vivobook!"), "asus vivobook");
    assert.equal(normaliseName("Mech. Keyboard"), "mech keyboard");
  });
});

describe("parseRamGB", () => {
  it("reads the capacity in GB", () => {
    assert.equal(parseRamGB("16GB"), 16);
    assert.equal(parseRamGB("8GB"), 8);
    assert.equal(parseRamGB(" 32 gb "), 32);
  });

  it("returns null for a missing or unreadable value, never 0", () => {
    for (const value of [undefined, null, "", "16", "16TB", "sixteen GB", 16]) {
      assert.equal(parseRamGB(value), null, String(value));
    }
  });
});

describe("findProduct", () => {
  it("finds an exact name, ignoring case and spacing", () => {
    const match = findProduct("  macbook AIR ");
    assert.equal(match.found, true);
    assert.equal(match.product.name, "MacBook Air");
    assert.equal(match.matchedBy, "name");
    assert.equal(match.requested, "macbook AIR");
  });

  it("finds every alias from the alias table", () => {
    const expected = {
      macbook: "MacBook Air",
      "mac air": "MacBook Air",
      "macbook air": "MacBook Air",
      vivobook: "ASUS Vivobook",
      asus: "ASUS Vivobook",
      ideapad: "Lenovo IdeaPad",
      lenovo: "Lenovo IdeaPad",
      dell: "Dell Inspiron",
      inspiron: "Dell Inspiron",
      mouse: "Logitech Mouse",
      logitech: "Logitech Mouse",
      keyboard: "Mechanical Keyboard",
      "mech keyboard": "Mechanical Keyboard",
    };
    for (const [alias, name] of Object.entries(expected)) {
      const match = findProduct(alias);
      assert.equal(match.found, true, alias);
      assert.equal(match.product.name, name, alias);
    }
    assert.equal(findProduct("macbook air").matchedBy, "name", "the full name wins over the identical alias");
    assert.equal(findProduct("Mac Air").matchedBy, "alias");
  });

  it("does not fuzzy-match unrelated or partial words", () => {
    for (const name of ["tablet", "air", "mac", "book", "apple macbook", "dell xps", "iPhone", "monitor", "logi"]) {
      const match = findProduct(name);
      assert.equal(match.found, false, name);
      assert.equal(match.ambiguous, false, name);
    }
  });

  it("lists the known products for an unknown name", () => {
    assert.deepEqual(findProduct("iPad").knownProducts, products.map((product) => product.name));
  });

  it("treats a category word as ambiguous and lists the candidates", () => {
    assert.deepEqual(findProduct("laptop"), {
      found: false,
      ambiguous: true,
      requested: "laptop",
      candidates: ["Lenovo IdeaPad", "ASUS Vivobook", "MacBook Air", "Dell Inspiron"],
    });
    assert.deepEqual(findProduct("Accessories").candidates, ["Logitech Mouse", "Mechanical Keyboard"]);
  });

  it("rejects a blank or over-long name", () => {
    assert.throws(() => findProduct("   "), RangeError);
    assert.throws(() => findProduct("--"), RangeError);
    assert.throws(() => findProduct("x".repeat(101)), RangeError);
    assert.throws(() => findProduct(42), TypeError);
  });

  it("works over another catalogue", () => {
    const finder = createProductFinder([{ id: 9, name: "Pixel Tablet", category: "tablet", price: 30000, stock: 1 }], {});
    assert.equal(finder("pixel tablet").found, true);
    assert.equal(finder("MacBook Air").found, false);
  });
});

describe("buildProductIndex", () => {
  it("fails fast on an alias for an unknown product", () => {
    assert.throws(() => buildProductIndex(products, { "Surface Pro": ["surface"] }), /unknown product "Surface Pro"/);
  });

  it("fails fast on one alias for two products", () => {
    assert.throws(() => buildProductIndex(products, { "MacBook Air": ["laptop x"], "Dell Inspiron": ["laptop x"] }), /ambiguous/);
  });

  it("every alias in the table points at a real product", () => {
    for (const name of Object.keys(PRODUCT_ALIASES)) {
      assert.ok(products.some((product) => product.name === name), name);
    }
  });
});

describe("resolveCategory", () => {
  it("accepts the category, its plural and its other words", () => {
    for (const word of ["laptop", "Laptops", "notebook"]) {
      assert.equal(resolveCategory(word).category, "laptop", word);
    }
    for (const word of ["accessories", "Accessory"]) {
      assert.equal(resolveCategory(word).category, "accessories", word);
    }
  });

  it("reports an unknown category with the known ones", () => {
    assert.deepEqual(resolveCategory("phones"), { found: false, requested: "phones", knownCategories: ["laptop", "accessories"] });
  });
});

describe("filterProducts", () => {
  it("treats maxPrice as inclusive: laptops at or under INR 60,000 include the Dell at exactly 60,000", () => {
    const result = filterProducts({ category: "laptop", maxPrice: 60000 });
    assert.deepEqual(names(result), ["Lenovo IdeaPad", "ASUS Vivobook", "Dell Inspiron"]);
    assert.equal(filterProducts({ category: "laptop", maxPrice: 59999 }).matches.length, 2);
  });

  it("returns stock and an inStock flag for every product, including out-of-stock ones", () => {
    const result = filterProducts({ category: "laptop", maxPrice: 60000 });
    assert.deepEqual(
      result.matches.map(({ name, stock, inStock }) => [name, stock, inStock]),
      [["Lenovo IdeaPad", 8, true], ["ASUS Vivobook", 5, true], ["Dell Inspiron", 0, false]],
    );
    assert.equal(result.inStockCount, 2);
  });

  it("applies a RAM minimum: 16GB within INR 60,000 → ASUS (in stock) and Dell (out of stock)", () => {
    const result = filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 });
    assert.deepEqual(names(result), ["ASUS Vivobook", "Dell Inspiron"]);
    assert.deepEqual(result.matches.filter((match) => match.inStock).map((match) => match.name), ["ASUS Vivobook"]);
  });

  it("returns nothing for a RAM requirement no product meets", () => {
    const result = filterProducts({ category: "laptop", minRamGB: 32 });
    assert.deepEqual([result.found, result.matches, result.inStockCount], [true, [], 0]);
  });

  it("excludes products without RAM when minRamGB is set, and says which", () => {
    const result = filterProducts({ category: "accessories", minRamGB: 8 });
    assert.deepEqual(result.matches, []);
    assert.deepEqual(result.excludedWithoutRam, ["Logitech Mouse", "Mechanical Keyboard"]);
    assert.equal(filterProducts({ category: "accessories" }).matches.length, 2, "without minRamGB they are included");
  });

  it("sorts by price and returns the whole category without filters", () => {
    assert.deepEqual(names(filterProducts({ category: "laptops" })), ["Lenovo IdeaPad", "ASUS Vivobook", "Dell Inspiron", "MacBook Air"]);
    assert.deepEqual(names(filterProducts({ category: "accessories", maxPrice: 1500 })), ["Logitech Mouse"]);
  });

  it("returns the product fields with RAM as a number or null", () => {
    const [mouse] = filterProducts({ category: "accessories" }).matches;
    assert.deepEqual(mouse, { name: "Logitech Mouse", category: "accessories", price: 1500, ramGB: null, stock: 20, inStock: true });
  });

  it("reports an unknown category as not found", () => {
    assert.equal(filterProducts({ category: "phones", maxPrice: 1000 }).found, false);
  });

  it("allows a maxPrice of 0 (matches nothing)", () => {
    assert.deepEqual(filterProducts({ category: "laptop", maxPrice: 0 }).matches, []);
  });

  for (const [label, filters, pattern] of [
    ["a negative maxPrice", { maxPrice: -1 }, /maxPrice must not be negative/],
    ["an infinite maxPrice", { maxPrice: Infinity }, /maxPrice must be a finite number/],
    ["a NaN maxPrice", { maxPrice: NaN }, /maxPrice must be a number/],
    ["a string maxPrice", { maxPrice: "60000" }, /maxPrice must be a number/],
    ["a huge maxPrice", { maxPrice: 1e9 }, /at most INR 1,00,00,000/],
    ["a fractional minRamGB", { minRamGB: 7.5 }, /minRamGB must be a whole number of GB from 1 to 128/],
    ["a zero minRamGB", { minRamGB: 0 }, /minRamGB/],
    ["a too-large minRamGB", { minRamGB: 256 }, /minRamGB/],
  ]) {
    it(`rejects ${label}`, () => {
      assert.throws(() => filterProducts({ category: "laptop", ...filters }), (error) => error instanceof RangeError && pattern.test(error.message));
    });
  }

  it("never changes the catalogue", () => {
    const before = structuredClone(products);
    filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 });
    assert.deepEqual(products, before);
  });
});

describe("checkStock", () => {
  it("reports an out-of-stock product", () => {
    const result = checkStock("Dell Inspiron");
    assert.deepEqual([result.found, result.product.stock, result.product.inStock], [true, 0, false]);
  });

  it("reports an in-stock product found by alias", () => {
    const result = checkStock("mac air");
    assert.deepEqual([result.product.name, result.product.stock, result.product.inStock, result.matchedBy], ["MacBook Air", 3, true, "alias"]);
  });

  it("reports unknown and ambiguous names as such, never as out of stock", () => {
    assert.equal(checkStock("iPad").ambiguous, false);
    assert.equal(checkStock("iPad").found, false);
    assert.equal(checkStock("laptop").ambiguous, true);
  });

  it("agrees with isInStock", () => {
    for (const product of products) {
      assert.equal(checkStock(product.name).product.inStock, isInStock(product));
    }
  });
});
