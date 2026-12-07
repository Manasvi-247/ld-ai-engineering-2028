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
  it("reads both keys and the model, with defaults for everything else", () => {
    const config = loadConfig({ GEMINI_API_KEY: SECRET, GEMINI_MODEL: "some-model", TAVILY_API_KEY: "tv" });
    assert.equal(config.geminiApiKey, SECRET);
    assert.equal(config.model, "some-model");
    assert.equal(config.tavilyApiKey, "tv");
    assert.equal(config.port, 3003);
    assert.equal(config.requestTimeoutMs, 60_000);
    assert.equal(config.cacheTtlMs, 600_000);
    assert.ok(config.temperature >= 0 && config.temperature <= 0.3);
  });

  it("reads optional PORT, REQUEST_TIMEOUT_MS and CACHE_TTL_MS", () => {
    const config = loadConfig({ ...BASE, PORT: "4000", REQUEST_TIMEOUT_MS: "30000", CACHE_TTL_MS: "0" });
    assert.deepEqual([config.port, config.requestTimeoutMs, config.cacheTtlMs], [4000, 30000, 0]);
  });

  for (const [name, value] of [["PORT", "abc"], ["PORT", "0"], ["PORT", "70000"], ["PORT", "3.5"], ["REQUEST_TIMEOUT_MS", "10"], ["CACHE_TTL_MS", "-1"]]) {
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
