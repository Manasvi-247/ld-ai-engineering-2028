/**
 * Starter data, copied verbatim from the assignment brief. All amounts are in
 * INR and belong to one simulated month.
 *
 * Frozen (the array and every record) so no code path can change it. The app
 * reads and writes a separate in-memory copy (see expenses/ledger.js).
 */
const expenses = [
  { id: 1, category: "food", amount: 450 },
  { id: 2, category: "travel", amount: 1200 },
  { id: 3, category: "shopping", amount: 2500 },
  { id: 4, category: "food", amount: 800 },
  { id: 5, category: "entertainment", amount: 1500 },
  { id: 6, category: "travel", amount: 600 },
  { id: 7, category: "food", amount: 950 },
  { id: 8, category: "shopping", amount: 3000 },
  { id: 9, category: "utilities", amount: 1800 },
  { id: 10, category: "entertainment", amount: 700 }
];
const monthlyBudget = 20000;

for (const expense of expenses) {
  Object.freeze(expense);
}
Object.freeze(expenses);

export { expenses, monthlyBudget };
