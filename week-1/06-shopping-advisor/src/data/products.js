/**
 * Starter data, copied verbatim from the assignment brief. All store prices
 * and stock values are fictional and in INR. Accessories have no `ram` field.
 *
 * Frozen (the array and every record) so no code path can change it: every
 * tool is read-only.
 */
const products = [
  { id: 1, name: "Lenovo IdeaPad", category: "laptop", price: 45000, stock: 8, ram: "8GB" },
  { id: 2, name: "ASUS Vivobook", category: "laptop", price: 55000, stock: 5, ram: "16GB" },
  { id: 3, name: "MacBook Air", category: "laptop", price: 90000, stock: 3, ram: "16GB" },
  { id: 4, name: "Dell Inspiron", category: "laptop", price: 60000, stock: 0, ram: "16GB" },
  { id: 5, name: "Logitech Mouse", category: "accessories", price: 1500, stock: 20 },
  { id: 6, name: "Mechanical Keyboard", category: "accessories", price: 3500, stock: 12 }
];

for (const product of products) {
  Object.freeze(product);
}
Object.freeze(products);

export { products };
