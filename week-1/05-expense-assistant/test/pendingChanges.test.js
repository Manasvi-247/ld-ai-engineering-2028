import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CONFIRMATION_ID_PATTERN, createConfirmationId, createPendingChanges } from "../src/expenses/pendingChanges.js";

function setup(options = {}) {
  let clock = 1_000;
  let counter = 0;
  const store = createPendingChanges({
    ttlMs: 5_000,
    now: () => clock,
    createId: () => `exp_${String((counter += 1)).padStart(8, "0")}`,
    ...options,
  });
  return { store, advance: (ms) => (clock += ms) };
}

describe("createConfirmationId", () => {
  it("creates short random ids in the documented format", () => {
    const ids = new Set(Array.from({ length: 50 }, createConfirmationId));
    assert.equal(ids.size, 50);
    for (const id of ids) {
      assert.match(id, CONFIRMATION_ID_PATTERN);
    }
  });
});

describe("createPendingChanges", () => {
  it("returns a stored change once", () => {
    const { store } = setup();
    const { id, expiresAt } = store.propose({ category: "food", amount: 500 });
    assert.equal(id, "exp_00000001");
    assert.equal(expiresAt, 6_000);
    assert.deepEqual(store.take(id), { ok: true, change: { category: "food", amount: 500 } });
  });

  it("refuses a second use of the same id", () => {
    const { store } = setup();
    const { id } = store.propose({ category: "food", amount: 500 });
    store.take(id);
    assert.deepEqual(store.take(id), { ok: false, reason: "used" });
  });

  it("refuses an expired id", () => {
    const { store, advance } = setup();
    const { id } = store.propose({ category: "food", amount: 500 });
    advance(5_000);
    assert.deepEqual(store.take(id), { ok: false, reason: "expired" });
    assert.deepEqual(store.take(id), { ok: false, reason: "unknown" });
  });

  it("accepts an id just before it expires", () => {
    const { store, advance } = setup();
    const { id } = store.propose({ category: "food", amount: 500 });
    advance(4_999);
    assert.equal(store.take(id).ok, true);
  });

  it("refuses an unknown id", () => {
    const { store } = setup();
    assert.deepEqual(store.take("exp_deadbeef"), { ok: false, reason: "unknown" });
  });

  it("stores a frozen copy, so the proposer cannot change it afterwards", () => {
    const { store } = setup();
    const change = { category: "food", amount: 500 };
    const { id } = store.propose(change);
    change.amount = 5_000_000;
    const { change: stored } = store.take(id);
    assert.equal(stored.amount, 500);
    assert.ok(Object.isFrozen(stored));
  });

  it("drops expired entries and keeps at most maxEntries", () => {
    const { store, advance } = setup({ maxEntries: 2 });
    store.propose({ category: "food", amount: 1 });
    advance(6_000);
    store.propose({ category: "food", amount: 2 });
    assert.equal(store.size, 1);
    store.propose({ category: "food", amount: 3 });
    store.propose({ category: "food", amount: 4 });
    assert.equal(store.size, 2);
    assert.deepEqual(store.take("exp_00000002"), { ok: false, reason: "unknown" });
    assert.equal(store.take("exp_00000004").ok, true);
  });

  it("never reuses an id that is still held", () => {
    const ids = ["exp_aaaaaaaa", "exp_aaaaaaaa", "exp_bbbbbbbb"];
    const store = createPendingChanges({ createId: () => ids.shift() });
    assert.equal(store.propose({ category: "food", amount: 1 }).id, "exp_aaaaaaaa");
    assert.equal(store.propose({ category: "food", amount: 2 }).id, "exp_bbbbbbbb");
  });
});
