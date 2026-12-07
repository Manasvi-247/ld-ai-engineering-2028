import { describe, it } from "node:test";
import assert from "node:assert/strict";

// config.js also loads the real config at import time; give it placeholder values first.
process.env.GEMINI_API_KEY ??= "test-key";
process.env.GEMINI_MODEL ??= "test-model";
const { loadConfig } = await import("../src/config.js");

const SECRET = "super-secret-value";

describe("loadConfig", () => {
  it("reads key and model and defaults the port to 3002", () => {
    const config = loadConfig({ GEMINI_API_KEY: SECRET, GEMINI_MODEL: "some-model" });
    assert.equal(config.apiKey, SECRET);
    assert.equal(config.model, "some-model");
    assert.equal(config.port, 3002);
    assert.ok(config.temperature >= 0 && config.temperature <= 0.3);
  });

  it("uses PORT when it is a valid integer", () => {
    assert.equal(loadConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "m", PORT: "4000" }).port, 4000);
  });

  for (const PORT of ["abc", "0", "70000", "3.5"]) {
    it(`rejects an invalid PORT (${PORT})`, () => {
      assert.throws(() => loadConfig({ GEMINI_API_KEY: "k", GEMINI_MODEL: "m", PORT }), /PORT/);
    });
  }

  for (const name of ["GEMINI_API_KEY", "GEMINI_MODEL"]) {
    it(`fails clearly when ${name} is missing or blank`, () => {
      const env = { GEMINI_API_KEY: "k", GEMINI_MODEL: "m" };
      delete env[name];
      assert.throws(() => loadConfig(env), new RegExp(name));
      assert.throws(() => loadConfig({ ...env, [name]: "   " }), new RegExp(name));
    });
  }

  it("never includes the key value in error messages", () => {
    assert.throws(
      () => loadConfig({ GEMINI_API_KEY: SECRET, GEMINI_MODEL: "m", PORT: "bad" }),
      (error) => !error.message.includes(SECRET),
    );
  });
});
