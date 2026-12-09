/**
 * Calls every custom tool directly, without the agent or any API key
 * (assignment steps 3 and 4): exact names, aliases, an ambiguous and an
 * unknown name, the inclusive price filter, the RAM filter, stock checks,
 * the calculate_bundle bonus tool, and invalid arguments that zod or the
 * business rules reject. The web search tool is not called (it needs a key).
 *
 * Usage: npm run try:tools
 */
import { products } from "../src/data/products.js";
import { createCustomTools } from "../src/tools/index.js";

const tools = Object.fromEntries(createCustomTools().map((tool) => [tool.name, tool]));

const cases = [
  ["exact name", "search_product", { productName: "MacBook Air" }],
  ["alias, mixed case", "search_product", { productName: "Mac Air" }],
  ["ambiguous name", "search_product", { productName: "laptop" }],
  ["unknown product", "search_product", { productName: "iPad" }],
  ["laptops at or under INR 60,000 (inclusive)", "filter_products", { category: "laptop", maxPrice: 60000 }],
  ["16GB within INR 60,000", "filter_products", { category: "laptops", maxPrice: 60000, minRamGB: 16 }],
  ["accessories with a RAM requirement", "filter_products", { category: "accessories", minRamGB: 8 }],
  ["out of stock", "check_stock", { productName: "Dell Inspiron" }],
  ["in stock, by alias", "check_stock", { productName: "mac air" }],
  [
    "bonus: bundle within budget",
    "calculate_bundle",
    {
      items: [
        { productName: "ASUS Vivobook", quantity: 1 },
        { productName: "Logitech Mouse", quantity: 1 },
        { productName: "Mechanical Keyboard", quantity: 1 },
      ],
      budget: 60000,
    },
  ],
  ["bonus: quantity beyond stock", "calculate_bundle", { items: [{ productName: "MacBook Air", quantity: 4 }], budget: 100000 }],
  ["bonus: unknown product", "calculate_bundle", { items: [{ productName: "iPad", quantity: 1 }, { productName: "mouse", quantity: 1 }] }],
  ["invalid: minRamGB not a whole number", "filter_products", { category: "laptop", minRamGB: 7.5 }],
  ["invalid: negative maxPrice", "filter_products", { category: "laptop", maxPrice: -1 }],
  ["invalid: quantity 0", "calculate_bundle", { items: [{ productName: "mouse", quantity: 0 }] }],
];

const before = JSON.stringify(products);

for (const [label, name, input] of cases) {
  console.log(`\n# ${label}: ${name}.invoke(${JSON.stringify(input)})`);
  try {
    console.log(await tools[name].invoke(input));
  } catch (error) {
    console.log(`rejected by the zod schema: ${error.message.split("\n")[0]}`);
  }
}

console.log(`\nCatalogue unchanged after all calls: ${JSON.stringify(products) === before}`);
