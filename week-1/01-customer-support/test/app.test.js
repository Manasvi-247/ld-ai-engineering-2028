import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app.js";
import { MAX_COMPLAINT_LENGTH, MAX_CUSTOMER_NAME_LENGTH } from "../src/routes/validateReplyRequest.js";

const validBody = {
  customerName: "Rahul",
  complaint: "I received a damaged product yesterday.",
  tone: "professional",
};

const silentLogger = { error() {} };

/** Builds an app whose model call is a recording fake. */
function setup(fakeImpl = async () => "Dear Rahul, damaged products are eligible for replacement after verification.") {
  const calls = [];
  const generateText = async (prompt) => {
    calls.push(prompt);
    return fakeImpl(prompt);
  };
  return { app: createApp({ generateText, logger: silentLogger }), calls };
}

function post(app, body) {
  return request(app).post("/support/reply").send(body);
}

describe("POST /support/reply - validation (400, model never called)", () => {
  let app;
  let calls;
  beforeEach(() => ({ app, calls } = setup()));

  const invalidCases = [
    ["customerName is missing", { complaint: validBody.complaint, tone: "friendly" }, /customerName is required/],
    ["complaint is missing", { customerName: "Rahul", tone: "friendly" }, /complaint is required/],
    ["tone is missing", { customerName: "Rahul", complaint: validBody.complaint }, /tone is required/],
    ["customerName is null", { ...validBody, customerName: null }, /customerName is required/],
    ["customerName is a number", { ...validBody, customerName: 42 }, /customerName must be a string/],
    ["complaint is an object", { ...validBody, complaint: { text: "broken" } }, /complaint must be a string/],
    ["complaint is an array", { ...validBody, complaint: ["broken"] }, /complaint must be a string/],
    ["tone is a boolean", { ...validBody, tone: true }, /tone must be a string/],
    ["complaint is empty", { ...validBody, complaint: "" }, /complaint must not be blank/],
    ["complaint is whitespace-only", { ...validBody, complaint: "  \n\t " }, /complaint must not be blank/],
    ["customerName is whitespace-only", { ...validBody, customerName: "   " }, /customerName must not be blank/],
    ["tone is whitespace-only", { ...validBody, tone: "  " }, /tone must not be blank/],
    ["tone is unsupported", { ...validBody, tone: "sarcastic" }, /tone must be one of: professional, friendly, apologetic/],
    ["customerName is too long", { ...validBody, customerName: "a".repeat(MAX_CUSTOMER_NAME_LENGTH + 1) }, /at most 100 characters/],
    ["complaint is too long", { ...validBody, complaint: "a".repeat(MAX_COMPLAINT_LENGTH + 1) }, /at most 2000 characters/],
    ["body is a JSON array", [validBody], /must be a JSON object/],
  ];

  for (const [name, body, expected] of invalidCases) {
    it(`returns 400 when ${name}`, async () => {
      const res = await post(app, body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, expected);
      assert.deepEqual(Object.keys(res.body), ["error"]);
      assert.equal(calls.length, 0);
    });
  }

  it("returns 400 for an empty body", async () => {
    const res = await request(app).post("/support/reply");
    assert.equal(res.status, 400);
    assert.match(res.body.error, /must be a JSON object/);
    assert.equal(calls.length, 0);
  });

  it("returns 400 for malformed JSON", async () => {
    const res = await request(app)
      .post("/support/reply")
      .set("Content-Type", "application/json")
      .send('{"customerName": "Rahul",');
    assert.equal(res.status, 400);
    assert.equal(res.body.error, "Request body must be valid JSON.");
    assert.equal(calls.length, 0);
  });

  it("returns 400 for a non-JSON content type", async () => {
    const res = await request(app)
      .post("/support/reply")
      .set("Content-Type", "text/plain")
      .send(JSON.stringify(validBody));
    assert.equal(res.status, 400);
    assert.match(res.body.error, /must be a JSON object/);
    assert.equal(calls.length, 0);
  });

  it("returns 413 for an oversized body", async () => {
    const res = await post(app, { ...validBody, padding: "a".repeat(20 * 1024) });
    assert.equal(res.status, 413);
    assert.ok(res.body.error);
    assert.equal(calls.length, 0);
  });

  it("accepts inputs exactly at the length caps", async () => {
    const res = await post(app, {
      ...validBody,
      customerName: "a".repeat(MAX_CUSTOMER_NAME_LENGTH),
      complaint: "a".repeat(MAX_COMPLAINT_LENGTH),
    });
    assert.equal(res.status, 200);
    assert.equal(calls.length, 1);
  });
});

describe("POST /support/reply - success (200)", () => {
  it("returns only { response } with the model text", async () => {
    const { app, calls } = setup(async () => "  Dear Rahul, we are sorry.  ");
    const res = await post(app, validBody);
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"], /application\/json/);
    assert.deepEqual(res.body, { response: "Dear Rahul, we are sorry." });
    assert.equal(calls.length, 1);
  });

  it("normalises tone case and trims fields before building the prompt", async () => {
    const { app, calls } = setup();
    const res = await post(app, { customerName: "  Rahul ", complaint: "  Box was crushed.  ", tone: " Apologetic " });
    assert.equal(res.status, 200);
    const [{ systemInstruction, contents }] = calls;
    assert.ok(systemInstruction.includes("## TONE: apologetic"));
    assert.ok(contents.includes("<customer_name>\nRahul\n</customer_name>"));
    assert.ok(contents.includes("<customer_complaint>\nBox was crushed.\n</customer_complaint>"));
  });

  for (const tone of ["professional", "friendly", "apologetic"]) {
    it(`accepts the ${tone} tone`, async () => {
      const { app } = setup();
      const res = await post(app, { ...validBody, tone });
      assert.equal(res.status, 200);
      assert.equal(typeof res.body.response, "string");
    });
  }
});

describe("POST /support/reply - upstream failures (502)", () => {
  it("returns a generic 502 when the model call throws", async () => {
    const { app } = setup(async () => {
      throw new Error("API key not valid: secret-detail");
    });
    const res = await post(app, validBody);
    assert.equal(res.status, 502);
    assert.deepEqual(Object.keys(res.body), ["error"]);
    assert.ok(!res.body.error.includes("secret-detail"));
  });

  for (const [label, value] of [["an empty string", ""], ["whitespace", "  \n "], ["undefined", undefined]]) {
    it(`returns 502 when the model returns ${label}`, async () => {
      const { app } = setup(async () => value);
      const res = await post(app, validBody);
      assert.equal(res.status, 502);
      assert.ok(res.body.error);
      assert.equal(res.body.response, undefined);
    });
  }
});

describe("unknown routes", () => {
  it("returns 404 JSON", async () => {
    const { app } = setup();
    const res = await request(app).get("/support/reply");
    assert.equal(res.status, 404);
    assert.match(res.body.error, /not found/);
  });
});
