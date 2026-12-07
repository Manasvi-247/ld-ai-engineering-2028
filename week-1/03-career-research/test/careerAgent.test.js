import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { AIMessage, fakeModel } from "langchain";
import { createApp } from "../src/app.js";
import { createAgentRunner, createCareerAgent } from "../src/agent/createCareerAgent.js";
import { SEARCH_LIMIT_MESSAGE } from "../src/agent/middleware.js";
import { createCareerAnalyzer } from "../src/research/analyzeCareer.js";
import { SEARCH_FAILED_NOTICE } from "../src/research/disclosures.js";
import { createSearchTool } from "../src/tools/searchTool.js";
import { captureLogger, validBody, wellFormedAnswer } from "./helpers.js";

/**
 * End-to-end tests of the real agent wiring (createAgent, TavilySearch, the
 * middleware and the output guards) with a scripted fake model and a fake
 * Tavily API client, so no key or network is needed.
 */

function fakeTavily({ fail = false } = {}) {
  return {
    rawResults: mock.fn(async ({ query }) => {
      if (fail) {
        throw new Error("Search service returned HTTP 401.");
      }
      const slug = query.toLowerCase().replace(/\W+/g, "-");
      return { query, results: [{ url: `https://jobs.example.com/${slug}`, title: query, content: "Node.js, SQL", score: 0.9 }] };
    }),
  };
}

function search(query) {
  return { name: "tavily_search", args: { query } };
}

/** Builds the full app around the real agent with the given fake model and Tavily client. */
function setup(model, tavily = fakeTavily()) {
  const agent = createCareerAgent({ model, searchTool: createSearchTool({ apiWrapper: tavily }) });
  const { logger, lines } = captureLogger();
  let clock = 0;
  const analyze = createCareerAnalyzer({
    runAgent: createAgentRunner(agent),
    reviseAnswer: async () => {
      throw new Error("revision not expected");
    },
    logger,
    deadlineMs: 5000,
    createId: () => "e2e1",
    currentYear: () => 2026,
    now: () => (clock += 100),
  });
  return { app: createApp({ analyze }), tavily, lines };
}

const post = (app, body = validBody()) => request(app).post("/career/analyze").send(body);

describe("career agent (real createAgent, fake model and Tavily)", () => {
  beforeEach(() => mock.method(console, "error", () => {}));
  afterEach(() => mock.restoreAll());

  it("runs parallel searches, returns a grounded answer and prints the live trace", async () => {
    const urls = ["https://jobs.example.com/backend-fresher-india-2026", "https://jobs.example.com/backend-skills-india-2026"];
    const model = fakeModel()
      .respondWithTools([search("backend fresher India 2026"), search("backend skills India 2026")])
      .respond(new AIMessage(wellFormedAnswer({ urls })));
    const { app, tavily, lines } = setup(model);

    const res = await post(app);

    assert.equal(res.status, 200);
    assert.equal(res.body.response, wellFormedAnswer({ urls }));
    assert.equal(tavily.rawResults.mock.callCount(), 2);
    assert.deepEqual(lines, [
      "[agent] e2e1 Backend Developer · Fresher · India · 4 wk",
      "[agent] e2e1 step 1 · model thinking…",
      "[agent] e2e1 step 1 · requested 2 searches (0.1s)",
      '[tool]  e2e1 tavily_search → "backend fresher India 2026"',
      '[tool]  e2e1 tavily_search → "backend skills India 2026"',
      "[tool]  e2e1 tavily_search ← 1 result (0.2s)",
      "[tool]  e2e1 tavily_search ← 1 result (0.2s)",
      "[agent] e2e1 step 2 · model thinking…",
      "[agent] e2e1 step 2 · final answer written (0.1s)",
      "[guard] e2e1 4/4 URLs verified · sections OK · 4 weeks OK",
      "[agent] e2e1 done in 0.9s · 2 searches · 2 model calls",
    ]);
  });

  it("uses fixed Tavily options whatever the model asks for", async () => {
    const model = fakeModel()
      .respondWithTools([{ name: "tavily_search", args: { query: "q", searchDepth: "advanced", timeRange: "day", topic: "news" } }])
      .respond(new AIMessage(wellFormedAnswer({ urls: ["https://jobs.example.com/q"] })));
    const { app, tavily } = setup(model);

    await post(app);

    const [params] = tavily.rawResults.mock.calls[0].arguments;
    assert.equal(params.searchDepth, "basic");
    assert.equal(params.maxResults, 5);
    assert.equal(params.timeRange, "year");
    assert.equal(params.topic, "general");
    assert.equal(params.includeAnswer, false);
    assert.equal(params.includeRawContent, false);
  });

  it("blocks searches over the per-request limit without calling Tavily and still answers", async () => {
    const model = fakeModel()
      .respondWithTools([search("a"), search("b")])
      .respondWithTools([search("c"), search("d")])
      .respond((messages) => {
        assert.ok(messages.some((m) => m.content === SEARCH_LIMIT_MESSAGE));
        return new AIMessage(wellFormedAnswer({ urls: ["https://jobs.example.com/a"] }));
      });
    const { app, tavily, lines } = setup(model);

    const res = await post(app);

    assert.equal(res.status, 200);
    assert.equal(tavily.rawResults.mock.callCount(), 3);
    assert.ok(lines.includes("[tool]  e2e1 tavily_search ← blocked, limit of 3 searches reached (0.1s)"));
    assert.ok(lines.at(-1).includes("3 searches (+1 blocked) · 3 model calls"));
  });

  it("stops a run that exceeds the model-call limit and returns 502", async () => {
    const model = fakeModel();
    for (let i = 0; i < 6; i += 1) {
      model.respondWithTools([search(`query ${i}`)]);
    }
    const { app, lines } = setup(model);

    const res = await post(app);

    assert.equal(res.status, 502);
    assert.equal(model.callCount, 4);
    assert.ok(lines.some((line) => line.startsWith("[error] e2e1") && /Model call limits exceeded/.test(line)));
  });

  it("tells the model about a failed search and discloses it to the client", async () => {
    const model = fakeModel()
      .respondWithTools([search("backend fresher India 2026")])
      .respond((messages) => {
        assert.match(messages.at(-1).content, /"error":"Search service returned HTTP 401\."/);
        return new AIMessage(wellFormedAnswer({ urls: [] }));
      });
    const { app, lines } = setup(model, fakeTavily({ fail: true }));

    const res = await post(app);

    assert.equal(res.status, 200);
    assert.ok(res.body.response.startsWith(SEARCH_FAILED_NOTICE));
    assert.ok(lines.includes("[tool]  e2e1 tavily_search ← failed: Search service returned HTTP 401. (0.1s)"));
  });

  it("retries a run that skipped search, and the search budget spans both runs", async () => {
    const model = fakeModel()
      .respond(new AIMessage("An answer with no research"))
      .respondWithTools([search("a"), search("b"), search("c"), search("d")])
      .respond(new AIMessage(wellFormedAnswer({ urls: ["https://jobs.example.com/a"] })));
    const { app, tavily, lines } = setup(model);

    const res = await post(app);

    assert.equal(res.status, 200);
    assert.equal(tavily.rawResults.mock.callCount(), 3);
    assert.ok(lines.some((line) => line.includes("no search was made → retrying")));
    assert.ok(lines.at(-1).includes("3 searches (+1 blocked) · 3 model calls"));
  });
});
