// Bonus: dependency-free unit tests for stage 1 and the stage selector (node:test + node:assert only).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createMemory, MEMORY_MODES, MEMORY_MODE_SUMMARY } from "../../src/memory/index.js";
import { createStatelessMemory } from "../../src/memory/statelessMemory.js";

describe("stateless memory", () => {
  test("never stores anything", () => {
    const memory = createStatelessMemory();
    assert.equal(memory.mode, "stateless");
    assert.equal(memory.append("chat-a", [{ role: "user", content: "q" }, { role: "assistant", content: "a" }]), 0);
    assert.deepEqual(memory.get("chat-a"), []);
    assert.equal(memory.count("chat-a"), 0);
    assert.equal(memory.clear("chat-a"), 0);
  });

  test("still validates its input", () => {
    const memory = createStatelessMemory();
    assert.throws(() => memory.append("chat-a", [{ role: "user", content: "" }]), /content/);
    assert.throws(() => memory.get(undefined), /conversationId/);
  });
});

describe("createMemory", () => {
  test("offers exactly the three stages, each with a startup summary", () => {
    assert.deepEqual(MEMORY_MODES, ["stateless", "array", "map"]);
    for (const mode of MEMORY_MODES) {
      assert.equal(createMemory(mode).mode, mode);
      assert.ok(MEMORY_MODE_SUMMARY[mode]);
    }
  });

  test("every stage has the same interface", () => {
    for (const mode of MEMORY_MODES) {
      const memory = createMemory(mode);
      for (const method of ["get", "append", "count", "clear"]) {
        assert.equal(typeof memory[method], "function", `${mode}.${method}`);
      }
    }
  });

  test("each map memory is independent of the others", () => {
    const a = createMemory("map");
    a.append("x", [{ role: "user", content: "q" }, { role: "assistant", content: "r" }]);
    assert.equal(createMemory("map").count("x"), 0);
  });

  test("rejects an unknown mode", () => {
    assert.throws(() => createMemory("redis"), /Unknown memory mode "redis"/);
  });
});
