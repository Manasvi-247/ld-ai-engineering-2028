import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CLIENT_ORIGIN, DEFAULT_PORT, loadConfig } from "../config/env.js";
import { createFailingModel } from "../services/failingModel.js";
import { SEED_PROFILES } from "../scripts/seedData.js";
import { parseProfileBody } from "../services/validation.js";

const FULL = {
  MONGO_URI: "mongodb://user:pass@host/db",
  GEMINI_API_KEY: "secret-key-value",
  GEMINI_MODEL: "some-model",
};

describe("loadConfig", () => {
  test("reads the values and applies the defaults", () => {
    assert.deepEqual(loadConfig(FULL), {
      port: DEFAULT_PORT,
      mongoUri: FULL.MONGO_URI,
      clientOrigin: DEFAULT_CLIENT_ORIGIN,
      geminiApiKey: FULL.GEMINI_API_KEY,
      geminiModel: "some-model",
    });
    assert.equal(DEFAULT_PORT, 8002);
    assert.equal(DEFAULT_CLIENT_ORIGIN, "http://localhost:5174");
    assert.equal(loadConfig({ ...FULL, PORT: "9100", CLIENT_ORIGIN: "http://localhost:3000" }).port, 9100);
  });

  test("fails fast naming every missing variable, without printing any value", () => {
    assert.throws(() => loadConfig({}), /Missing MONGO_URI, GEMINI_API_KEY, GEMINI_MODEL/);
    assert.throws(() => loadConfig({ ...FULL, GEMINI_MODEL: "  " }), /Missing GEMINI_MODEL/);
    try {
      loadConfig({ ...FULL, GEMINI_MODEL: "" });
    } catch (error) {
      assert.doesNotMatch(error.message, /secret-key-value|user:pass/);
    }
  });

  test("rejects an invalid PORT", () => {
    for (const PORT of ["abc", "0", "70000", "80.5"]) assert.throws(() => loadConfig({ ...FULL, PORT }), /PORT/);
  });
});

test("the provider-failure model always throws", async () => {
  await assert.rejects(createFailingModel({ delayMs: 0 }).invoke([]), /Simulated provider failure/);
});

test("seed data: synthetic profiles that pass validation, unique by role + level", () => {
  assert.equal(SEED_PROFILES.length, 3);
  for (const profile of SEED_PROFILES) assert.deepEqual(parseProfileBody(profile).value, profile);
  assert.equal(new Set(SEED_PROFILES.map((p) => `${p.role}|${p.experienceLevel}`)).size, 3);
  assert.deepEqual(SEED_PROFILES[0], {
    role: "Frontend Developer",
    experienceLevel: "Intermediate",
    topics: ["JavaScript", "React", "Browser APIs"],
  });
});
