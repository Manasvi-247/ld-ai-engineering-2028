import { describe, it } from "node:test";
import assert from "node:assert/strict";

// config.js also loads the real config at import time; give it placeholder values first.
process.env.GEMINI_API_KEY ??= "test-key";
process.env.GEMINI_MODEL ??= "test-model";
process.env.TAVILY_API_KEY ??= "test-tavily-key";
const { loadConfig } = await import("../src/config.js");

const SECRET = "super-secret-value";
const BASE = Object.freeze({ GEMINI_API_KEY: "k", GEMINI_MODEL: "m", TAVILY_API_KEY: "t" });

describe("loadConfig", () => {
  it("reads the keys and model, with defaults for everything else", () => {
    const config = loadConfig({ ...BASE, GEMINI_API_KEY: SECRET, GEMINI_MODEL: "some-model" });
    assert.equal(config.geminiApiKey, SECRET);
    assert.equal(config.model, "some-model");
    assert.equal(config.tavilyApiKey, "t");
    assert.equal(config.port, 3006);
    assert.equal(config.requestTimeoutMs, 60_000);
    assert.equal(config.temperature, 0);
    assert.ok(Object.isFrozen(config));
  });

  it("trims surrounding whitespace from required values", () => {
    assert.equal(loadConfig({ ...BASE, GEMINI_MODEL: "  some-model  " }).model, "some-model");
  });

  it("reads optional PORT and REQUEST_TIMEOUT_MS", () => {
    const config = loadConfig({ ...BASE, PORT: "4000", REQUEST_TIMEOUT_MS: "45000" });
    assert.deepEqual([config.port, config.requestTimeoutMs], [4000, 45000]);
  });

  it("uses the defaults when optional values are blank", () => {
    const config = loadConfig({ ...BASE, PORT: "", REQUEST_TIMEOUT_MS: "  " });
    assert.deepEqual([config.port, config.requestTimeoutMs], [3006, 60_000]);
  });

  for (const [name, value] of [["PORT", "abc"], ["PORT", "0"], ["PORT", "70000"], ["PORT", "3.5"], ["REQUEST_TIMEOUT_MS", "10"], ["REQUEST_TIMEOUT_MS", "999999"]]) {
    it(`rejects an invalid ${name} (${value})`, () => {
      assert.throws(() => loadConfig({ ...BASE, [name]: value }), new RegExp(name));
    });
  }

  for (const name of ["GEMINI_API_KEY", "GEMINI_MODEL", "TAVILY_API_KEY"]) {
    it(`fails clearly when ${name} is missing or blank`, () => {
      const env = { ...BASE };
      delete env[name];
      assert.throws(() => loadConfig(env), new RegExp(name));
      assert.throws(() => loadConfig({ ...env, [name]: "   " }), new RegExp(name));
    });
  }

  it("never includes a key value in error messages", () => {
    assert.throws(
      () => loadConfig({ ...BASE, GEMINI_API_KEY: SECRET, TAVILY_API_KEY: SECRET, PORT: "bad" }),
      (error) => !error.message.includes(SECRET),
    );
  });
});
