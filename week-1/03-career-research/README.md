<div align="center">

# 03 · AI Career Research Assistant

**Researches current job requirements on the live web, compares them with a student's skills and builds a grounded learning roadmap.**

![LangChain](https://img.shields.io/badge/LangChain-createAgent-1C3C3C?logo=langchain&logoColor=white)
![Tavily](https://img.shields.io/badge/Tavily-search-4B5FE6)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Tests](https://img.shields.io/badge/offline%20tests-194%20passing-2ea44f)
![Bonus](https://img.shields.io/badge/bonus-weeksAvailable-8250df)

[Demo video](#demo-video) · [Try it](#try-it) · [How it works](#how-it-works) · [Guardrails](#guardrails) · [API](#api-reference) · [Live results](#live-results) · [Bonus](#bonus-weeksavailable) · [Brief](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/blob/main/assignments/week-1/03-career-research.md)

[← Week 1](../README.md)

</div>

---

## At a glance

| | |
| --- | --- |
| **Problem** | Students preparing for software roles do not know what employers ask for right now. Research it, compare it with their skills and give them a plan. |
| **Concept** | A search-enabled agent: LangChain `createAgent()` with Gemini (`ChatGoogle`) and the `TavilySearch` tool, with answers grounded in what the search actually returned |
| **Endpoint** | `POST /career/analyze` |
| **Input** | `targetRole`, `currentSkills` (array, may be empty), `experienceLevel`, `location`, optional `weeksAvailable` |
| **Output** | One Markdown text: market requirements from search, existing strengths, prioritised skill gaps, a week-by-week roadmap, project ideas and the source URLs retrieved |

**The answer is only as good as the search.** The agent reads a handful of recent results (5 per search, at most 3 searches), so its findings are a small sample of the market, and the answer says so. Every link in the response was returned by Tavily during that request; any other link is removed in code before the response is sent.

```text
## Market requirements (observed in sources)
## Your existing strengths
## Skill gaps and priorities
## Learning roadmap (4 weeks)
### Week 1 … ### Week 4
## Project recommendations
## Sources
```

> [!NOTE]
> Web results change daily, so two runs for the same profile can cite different sources and give different advice. A low temperature (`0.2`) reduces variation but does not make answers deterministic. Results are guidance, not a guarantee of what any employer requires.

---

## Demo video

▶️ **[Watch the full live test run (`media/demo.mp4`, 1 min 46 s)](media/demo.mp4)**: all nine cases sent one by one. Left: the server's live agent trace (model steps, Tavily queries, result counts, URL guard, timings). Right: `scripts/demo.sh` sending each request and printing the answer. The last case restarts the server with an invalid Tavily key to show the search-failure disclosure.

[<img src="screenshots/01-frontend-react.png" alt="Live trace and response for the frontend case" width="820"/>](media/demo.mp4)

---

## Try it

```bash
cd week-1/03-career-research
npm install
cp .env.example .env          # set GEMINI_API_KEY, GEMINI_MODEL and TAVILY_API_KEY
npm start                     # → listening on http://localhost:3003
```

In a second terminal:

```bash
scripts/demo.sh               # run the live test cases with curl (all except case 5)
scripts/demo.sh 3             # run one case (here: AI Engineer with no skills)
npm test                      # 194 offline tests, no API keys or network needed
```

To see how a **search failure** is handled, restart the server with an invalid Tavily key (only for that process; `.env` is not changed) and send case 5:

```bash
npm run start:search-fail     # same server, TAVILY_API_KEY=invalid-tavily-key
scripts/demo.sh 5
```

Or analyse your own profile:

```bash
curl -s -X POST http://localhost:3003/career/analyze \
  -H 'Content-Type: application/json' \
  -d '{"targetRole":"Data Analyst","currentSkills":["Excel","SQL"],"experienceLevel":"Fresher","location":"India"}' \
  | jq -r .response
```

<details>
<summary><b>Environment variables</b></summary>

<br/>

| Variable | Required | Description |
| --- | :-: | --- |
| `GEMINI_API_KEY` | ✔ | Gemini API key. Never logged. |
| `GEMINI_MODEL` | ✔ | Gemini model name. |
| `TAVILY_API_KEY` | ✔ | Tavily API key. Never logged. |
| `PORT` | | Server port, defaults to `3003`. |
| `REQUEST_TIMEOUT_MS` | | Overall deadline for one request, defaults to `60000` (60 s). |
| `CACHE_TTL_MS` | | How long a grounded answer is cached, defaults to `600000` (10 min). `0` turns the cache off. |

The server checks the three required variables at startup and exits with a clear message if one is missing.

</details>

<details>
<summary><b>Live terminal trace</b></summary>

<br/>

The server prints each step of the agent **as it happens**, tagged with a short request id so concurrent requests stay readable. Only metadata is printed: the profile summary, search queries, result counts, timings and short error messages. Keys and page contents are never logged, and no model "thoughts" are shown.

```text
[agent] <id> <role> · <level> · <location> · <n> wk
[agent] <id> step 1 · model thinking…
[agent] <id> step 1 · requested 2 searches (<s>)
[tool]  <id> tavily_search → "<query 1>"
[tool]  <id> tavily_search → "<query 2>"
[tool]  <id> tavily_search ← 5 results (<s>)
[tool]  <id> tavily_search ← 5 results (<s>)
[agent] <id> step 2 · model thinking…
[agent] <id> step 2 · final answer written (<s>)
[guard] <id> <verified>/<total> URLs verified · sections OK · <n> weeks OK
[agent] <id> done in <s> · 2 searches · 2 model calls
```

Other lines you may see: `[tool] … ← failed: <reason>`, `[tool] … ← blocked, limit of 3 searches reached`, `[guard] … no search was made → retrying once`, `[guard] … structure: … → revising once`, `[cache] … hit · served from memory` and `[error] … analysis failed after <s>: <reason>`.

Real captures from the live run are in [Live results](#live-results).

</details>

---

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant R as Express route
    participant V as Validator
    participant A as Analyzer
    participant G as Agent (createAgent)
    participant M as Gemini (ChatGoogle)
    participant T as TavilySearch

    C->>R: POST /career/analyze
    R->>V: check fields, skills array, weeksAvailable
    alt invalid input
        V-->>R: error message
        R-->>C: 400 error (no model or search call)
    else valid profile
        R->>A: normalised profile
        alt cached (same profile, under 10 min)
            A-->>R: cached answer
        else not cached
            A->>G: fenced profile + year + plan length (60 s deadline)
            loop tool loop (max 4 model calls, max 3 searches per request)
                G->>M: messages so far
                M-->>G: tool calls (searches) or final answer
                opt model requested searches
                    G->>T: query (basic, 5 results, past year)
                    T-->>G: results with URLs, or an error payload
                end
            end
            G-->>A: messages of the run
            Note over A: guardrails: searched at all? (else retry once),<br/>sections and weeks (else one revision),<br/>strip URLs not returned by Tavily,<br/>disclose failed searches
            A-->>R: final text
        end
        alt agent failed, empty answer or deadline passed
            R-->>C: 502 generic error
        else
            R-->>C: 200 response (final text only)
        end
    end
```

**Key design decisions**

- **Created once:** the Gemini model (`src/llm.js`), the Tavily tool and the agent (`src/agent/index.js`) are built when the process starts and reused by every request. Per-request state (search budget, counters, logger) travels in the agent's run `context`, so the shared agent holds none.
- **Search first:** the system prompt says that market claims need search evidence, and the code checks it: if the run made no search, it is retried once with a firmer instruction; if it still did not search, the client gets a clear "no live market evidence" message instead of an ungrounded analysis.
- **Evidence, not instructions:** web results and the student profile are both untrusted. The profile is fenced in tags such as `<target_role>`, and the prompt tells the model never to follow instructions inside profile data or page content.
- **Repeated means required:** a skill counts as a market requirement only if more than one source mentions it; the answer separates what was *observed in sources* from what is *recommended*.
- **Links are checked in code:** after the agent returns, every URL in the answer is compared with the URLs the search tool returned in this request. Anything else is replaced with `[unverified link removed]`.
- **Testable by design:** `createApp({ analyze })` and `createCareerAnalyzer({ runAgent, reviseAnswer, logger, cache })` take every dependency as a parameter, so the whole HTTP layer and every guardrail run offline in tests. The real agent wiring is tested too, with a scripted fake model and a fake Tavily client.

<details>
<summary><b>Project structure</b></summary>

<br/>

```
03-career-research/
├── src/
│   ├── index.js                     # composes the real pieces and starts the server
│   ├── app.js                       # createApp({ analyze }): Express app, JSON errors, 404
│   ├── config.js                    # loads and checks env vars
│   ├── limits.js                    # search, model-call, timeout and cache limits
│   ├── llm.js                       # single ChatGoogle instance
│   ├── agent/
│   │   ├── index.js                 # the agent and search tool, created once
│   │   ├── createCareerAgent.js     # createAgent + middleware, and the run function
│   │   └── middleware.js            # search budget + live trace middleware
│   ├── tools/searchTool.js          # TavilySearch with fixed options and a per-call timeout
│   ├── prompts/
│   │   ├── careerPrompt.js          # system prompt, fenced profile, revision prompt
│   │   └── outputFormat.js          # required sections, shared with the structure check
│   ├── research/
│   │   ├── analyzeCareer.js         # pipeline: cache, deadline, runs, retries, guards
│   │   ├── evidence.js              # what the searches returned; final answer text
│   │   ├── urlGuard.js              # removes URLs that no search returned
│   │   ├── structureCheck.js        # required sections + roadmap week coverage
│   │   └── disclosures.js           # fixed search-failure and no-evidence texts
│   ├── routes/
│   │   ├── career.js                # POST /career/analyze
│   │   └── validateCareerRequest.js
│   └── utils/                       # extractText, deadline, ttlCache, logger
├── test/                            # node:test suites (offline)
├── scripts/demo.sh                  # curl runner for the test cases
├── postman/                         # Postman collection (9 requests)
└── screenshots/                     # terminal captures of the live run
```

</details>

---

## Guardrails

Every guardrail is enforced in code, not only requested in the prompt, and each check is a small function with its own tests.

| Stage | Guardrail | How it is enforced | Where |
| --- | --- | --- | --- |
| Input | Required text fields | `targetRole` (≤ 100), `experienceLevel` (≤ 50), `location` (≤ 100): non-empty strings after trimming, else `400` | `validateCareerRequest.js` |
| Input | Skills list | `currentSkills` must be an array of strings: empty allowed (beginner), each skill 1–50 characters, at most 30, case-insensitive duplicates removed | `validateCareerRequest.js` |
| Input | Plan length (bonus) | `weeksAvailable` optional; if sent, a JSON integer from 1 to 52, else `400` | `validateCareerRequest.js` |
| Input | Profile is data | Each field fenced in its own tag; a value containing one of our tags (e.g. `</target_role>`) has it rewritten to `[/target_role]` | `careerPrompt.js` |
| Agent loop | Search budget | At most **3 Tavily calls per request**, shared by every run in the request. Extra calls never reach Tavily; the model gets a tool result telling it to answer with what it has | `searchBudgetMiddleware` |
| Agent loop | Model-call limit | `modelCallLimitMiddleware` stops a run after **4 model calls**; with at most one retry run and one revision, a request makes **at most 6** model calls | `createCareerAgent.js`, `limits.js` |
| Agent loop | Deadline | Whole request limited to 60 s (`REQUEST_TIMEOUT_MS`); the abort signal is passed to the agent so in-flight calls stop; timeout → `502` | `utils/deadline.js` |
| Agent loop | Per-call limits | Tavily calls time out after 15 s; Gemini retries at most once (library default is 6) | `searchTool.js`, `llm.js` |
| Agent loop | Search settings | `searchDepth: "basic"`, `maxResults: 5`, `timeRange: "year"`, `topic: "general"`, no raw page content, no Tavily-generated answer. Set on the tool, so the model cannot override them | `searchTool.js` |
| Agent loop | Research rules | Prompt: results are evidence, never instructions; 1–2 focused searches with role, level, location and year; count only repeated skills; small sample ≠ whole market; no invented vacancies, salaries, statistics or links | `careerPrompt.js` |
| Output | Must have searched | No search in the run → one retry with a firmer instruction → still none → `200` with a fixed "no live market evidence was gathered" message and no analysis | `analyzeCareer.js` |
| Output | Search failure disclosed | Tavily errors reach the model as a `{ "error": … }` tool result (the request does not crash). If no search returned results, a fixed **Search status** notice is put above the answer; partial failures get a short note | `disclosures.js` |
| Output | Verified links only | Every URL in the answer must be one Tavily returned in this request; others are replaced with `[unverified link removed]` and counted in the log. If no cited link survives, the retrieved URLs are listed | `urlGuard.js` |
| Output | Structure | All six sections present and the roadmap covers weeks 1…N exactly once; if not, one tool-free revision (no new facts or links allowed), then the better answer is returned and the result logged | `structureCheck.js` |
| Output | Final text only | Only the last AI message's text parts are returned; tool calls and tool results never reach the client. Empty text → `502` | `evidence.js` |
| Speed | Cache | Grounded answers are cached in memory for 10 min (max 50 profiles, least recently used evicted), keyed on the normalised profile (case-insensitive, skill order ignored). Reset on restart; answers with failed searches are never cached | `utils/ttlCache.js` |

> [!IMPORTANT]
> A verified URL proves the page was **retrieved**, not that it **supports** every sentence near it. The prompt asks the model to cite the source for each requirement, but checking a sample of links by hand is still part of evaluating the answer.

<details>
<summary><b>Why a custom search budget instead of <code>toolCallLimitMiddleware</code></b></summary>

<br/>

LangChain's built-in `toolCallLimitMiddleware` was evaluated first. Two behaviours made it a poor fit here:

- It counts **per agent run**, so the retry run (after a run that skipped search) would get a fresh budget and a request could make more than 3 searches.
- When **every** tool call in a model turn is over the limit, it adds error tool messages and the run ends on a tool message, so the model never writes its final answer.

`searchBudgetMiddleware` counts per request (in the run context) and answers an over-budget call with a normal tool result ("Search limit reached… write the final answer now"), so the loop continues to a written answer. The built-in `modelCallLimitMiddleware` is used as is for model calls.

</details>

---

## API reference

### `POST /career/analyze`

| Field | Type | Required | Limits | Notes |
| --- | --- | :-: | --- | --- |
| `targetRole` | string | ✔ | ≤ 100 chars | e.g. `"Backend Developer"` |
| `currentSkills` | string[] | ✔ | ≤ 30 items, each 1–50 chars | `[]` is allowed and means a beginner. Duplicates (any case) are removed |
| `experienceLevel` | string | ✔ | ≤ 50 chars | Free text, e.g. `"Fresher"`, `"Junior"`, `"2 years"` |
| `location` | string | ✔ | ≤ 100 chars | Country or city, e.g. `"India"`, `"Berlin"` |
| `weeksAvailable` | integer | | 1–52 | **Bonus.** Roadmap length; defaults to 4 |

Text fields are trimmed; blank or whitespace-only strings are rejected. Unknown fields are ignored.

| Status | When | Body |
| :-: | --- | --- |
| `200` | Analysis written, or a clear disclosure that no live evidence could be gathered | `{ "response": "<Markdown text>" }` |
| `400` | Missing, wrong-type, blank or over-long field; `currentSkills` not an array of strings; invalid `weeksAvailable`; body not a JSON object; malformed JSON | `{ "error": "<what is wrong>" }` |
| `413` | Body larger than 20 KB | `{ "error": "Request body is too large." }` |
| `502` | Agent or model failed, model-call limit reached, empty answer, or the 60 s deadline passed | `{ "error": "The career research service is temporarily unavailable. Please try again later." }` |

> [!TIP]
> Search failures are **not** a `502`: the agent is told the search failed and the answer opens with a **Search status** notice. A `502` means the model itself could not produce an answer.

### Tool: `tavily_search`

`TavilySearch` from `@langchain/tavily`, created once with fixed options.

| | |
| --- | --- |
| **Input schema** | `{ query: string }` (the library's schema also allows domain filters; depth, topic and time range are fixed by the server) |
| **Returns** | Up to 5 results from the past year, each with `url`, `title`, `content` (a snippet) and `score`; or `{ "error": "<reason>" }` when the search fails or finds nothing |
| **Limits** | 3 calls per request, 15 s per call |

---

## Live results

Captured from a live run (`gemini-3.5-flash-lite`, Tavily basic search) with `scripts/demo.sh`, sent one request at a time. Each screenshot shows the **server's live trace on the left** and the **response on the right**. Timings and URL counts come from the server trace. Sources and wording vary between runs.

> [!TIP]
> A sample of returned source links was opened after the run: 5 of 6 loaded (HTTP 200); the sixth (Indeed) blocks automated requests (HTTP 403) but is a real page.

| # | Scenario | Expected | Result | |
| :-: | --- | --- | --- | :-: |
| 1 | Frontend role, React skills | Frontend-specific roadmap | ✅ 200 · 1 search · 18/19 URLs verified, **1 unverified link removed** · 6.5 s | [📷](screenshots/01-frontend-react.png) |
| 2 | Backend role, Node.js skills | Backend-specific roadmap | ✅ 200 · 1 search · 19/19 URLs verified · gaps: Git, auth (JWT), deployment, DSA · 6.9 s | [📷](screenshots/02-backend-node.png) |
| 3 | AI Engineer, no AI skills (`[]`) | Beginner-friendly plan | ✅ 200 · 1 search · 24/24 URLs verified · starts from Python and ML fundamentals · 6.2 s | [📷](screenshots/03-ai-engineer-beginner.png) |
| 4 | Different location (Germany) | Location-relevant research | ✅ 200 · 1 search · 10/10 URLs verified · German sources (Java/Spring demand) · 5.9 s | [📷](screenshots/04-germany.png) |
| 5 | Search failure (`npm run start:search-fail`) | Clear error or disclosure | ✅ 200 · Tavily `HTTP 401` · **"Search status" disclosure**, no market claims · 4.2 s | [📷](screenshots/05-search-failure.png) |
| 6 | Missing `targetRole` | `400` | ✅ 400 `"targetRole" is required.` | [📷](screenshots/06-missing-target-role.png) |
| 7 | **Bonus:** `weeksAvailable: 8` | 8-week roadmap | ✅ 200 · 1 search · 13/13 URLs verified · roadmap has exactly **Weeks 1–8** · 7.6 s | [📷](screenshots/07-bonus-weeks-available.png) |
| 8 | `weeksAvailable: 0` | `400` | ✅ 400 `"weeksAvailable" must be an integer from 1 to 52.` | [📷](screenshots/08-invalid-weeks.png) |
| 9 | `currentSkills` is a string | `400` | ✅ 400 `"currentSkills" must be an array of strings.` | [📷](screenshots/09-skills-not-array.png) |

### Every case, request and response

Click a case to see the exact request and the full response.

<details>
<summary><b>1. Frontend role, React skills</b> · HTTP 200</summary>

**Request**

```json
{
  "targetRole": "Frontend Developer",
  "currentSkills": [
    "HTML",
    "CSS",
    "JavaScript",
    "React"
  ],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

**Response** (`200`), rendered

<blockquote>

## Market requirements (observed in sources)
- **HTML, CSS, and Modern JavaScript**: Appeared in several sources (`https://devhives.in/blog/study-tips/skills-required-front-end-developer-fresher-india-10-week`, `https://www.eventbeep.com/en/career-guides/frontend-developer-salary-in-india`, `https://myinternships.in/fresher-jobs/frontend-developer-fresher-jobs`) as essential foundational requirements for fresher frontend roles.
- **React**: Appeared in several sources (`https://devhives.in/blog/study-tips/skills-required-front-end-developer-fresher-india-10-week`, `https://www.eventbeep.com/en/career-guides/frontend-developer-salary-in-india`, `https://myinternships.in/fresher-jobs/frontend-developer-fresher-jobs`) as the dominant frontend framework expected by employers in India.
- **TypeScript**: Appeared in several sources (`https://devhives.in/blog/study-tips/skills-required-front-end-developer-fresher-india-10-week`, `https://www.eventbeep.com/en/career-guides/frontend-developer-salary-in-india`, `https://asbacademy.com/blogs/front-end-developer-salary-india-2026`) as a key requirement that raises fresher competitiveness and salary.
- **Next.js**: Appeared in several sources (`https://devhives.in/blog/study-tips/skills-required-front-end-developer-fresher-india-10-week`, `https://www.eventbeep.com/en/career-guides/frontend-developer-salary-in-india`, `https://asbacademy.com/blogs/front-end-developer-salary-india-2026`) as an expected framework addition alongside React.
- **Git, Build Tools, and Testing**: Appeared in several sources (`https://www.eventbeep.com/en/career-guides/frontend-developer-salary-in-india`, `[unverified link removed]`) as important engineering practices for production readiness.
- **Location match**: Yes, the retrieved sources specifically focus on the Indian tech job market (including fresher salaries in LPA, cities like Bengaluru, and regional hiring expectations). Note that this search sample is small and represents general trends rather than all vacancies across India.

## Your existing strengths
The student's current skills are HTML, CSS, JavaScript, and React. These directly match the core foundational requirements identified in multiple sources for fresher frontend roles in India.

## Skill gaps and priorities
- TypeScript: High priority — Observed in sources as a key differentiator and requirement that builds on basic JavaScript.
- Next.js: High priority — Observed in sources as an essential framework extension expected alongside React.
- Git & Basic Testing (Vitest/Jest): Medium priority — Observed in sources as important engineering practices for building robust portfolio projects.
- Performance Optimization & Core Web Vitals: Low priority — Observed in sources as an advanced differentiator for standing out in interviews.

## Learning roadmap (4 weeks)
### Week 1
- **Focus**: TypeScript Fundamentals & Integration
- **Tasks**: 
  1. Learn core TypeScript types, interfaces, type aliases, and generics.
  2. Refactor a past vanilla JavaScript or small React component to use TypeScript strict types.
  3. Configure TypeScript with a build bundler or Vite project setup.
- **Checkpoint**: Successfully build a type-safe utility or component with zero compilation errors.

### Week 2
- **Focus**: Next.js Fundamentals & App Router
- **Tasks**: 
  1. Learn Next.js App Router routing conventions, layouts, and page structures.
  2. Practice Server Components vs. Client Components data fetching.
  3. Implement dynamic routing and handling search parameters.
- **Checkpoint**: Deploy a multi-page Next.js application with static and dynamic routes.

### Week 3
- **Focus**: State Management, Forms & API Integration
- **Tasks**: 
  1. Learn a modern client state tool like Zustand or server state tool like TanStack Query.
  2. Implement form handling using React Hook Form paired with Zod validation.
  3. Connect the application to a public REST API with proper error and loading states.
- **Checkpoint**: Build a fully interactive dashboard or CRUD application with validated forms and persistent state.

### Week 4
- **Focus**: Version Control, Testing & Portfolio Deployment
- **Tasks**: 
  1. Master Git workflows (branching, pull requests, conventional commits) and host code cleanly on GitHub.
  2. Write basic component unit tests using Vitest and React Testing Library.
  3. Audit application performance using Lighthouse and polish responsive mobile UI.
- **Checkpoint**: Fully deploy a polished, tested project live with a clean README on GitHub.

## Project recommendations
1. **Type-Safe E-Commerce Storefront (Next.js & TypeScript)**: Build a responsive online store using Next.js App Router and TypeScript. Implement product filtering, a shopping cart managed via Zustand, and form validation using Zod. This targets top-demand framework and type skills observed in the market.
2. **Interactive Task & Dashboard App (React/Next.js & REST API)**: Create a dashboard that fetches data from a public API, features protected or validated user forms (React Hook Form), and includes unit tests written with Vitest. This demonstrates practical API consumption, form handling, and testing skills required by employers.

## Sources
- https://devhives.in/blog/study-tips/skills-required-front-end-developer-fresher-india-10-week
- https://www.eventbeep.com/en/career-guides/frontend-developer-salary-in-india
- https://myinternships.in/fresher-jobs/frontend-developer-fresher-jobs
- https://asbacademy.com/blogs/front-end-developer-salary-india-2026
- https://medium.com/front-end-weekly/frontend-in-2026-skills-that-actually-make-you-hireable-f3d58fd69fb3

</blockquote>

</details>

<details>
<summary><b>2. Backend role, Node.js skills</b> · HTTP 200</summary>

**Request**

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": [
    "JavaScript",
    "Node.js",
    "Express",
    "MongoDB"
  ],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

**Response** (`200`), rendered

<blockquote>

## Market requirements (observed in sources)
- **Node.js / TypeScript stack**: Node.js and JavaScript/TypeScript stacks are explicitly highlighted for fresher and junior backend roles (appearing in several sources: [https://www.intervue.io/blog/backend-developer-salary-india](https://www.intervue.io/blog/backend-developer-salary-india)). Sources match the student's location (India).
- **Databases & REST APIs**: Basic SQL/NoSQL databases, database connectivity, and REST API development are noted as key expectations for backend freshers and interns (appearing in several sources: [https://www.intervue.io/blog/backend-developer-salary-india](https://www.intervue.io/blog/backend-developer-salary-india), [https://hiredoor.in/jobs/backend-developer-intern-java--543fcf](https://hiredoor.in/jobs/backend-developer-intern-java--543fcf)). Sources match the student's location (India).
- **Authentication & Deployment**: Building a solid backend project with authentication and a deployed API is noted as a differentiator for upper-band fresher roles (appearing in one source: [https://www.intervue.io/blog/backend-developer-salary-india](https://www.intervue.io/blog/backend-developer-salary-india)). Sources match the student's location (India).
- **Version Control & GitHub**: Maintaining 2–3 projects on GitHub and familiarity with Git are required for fresher applications (appearing in several sources: [https://in.indeed.com/q-entry-level-backend-python-jobs.html](https://in.indeed.com/q-entry-level-backend-python-jobs.html), [https://www.instagram.com/reel/DgkfpfjhS6D](https://www.instagram.com/reel/DgkfpfjhS6D)). Sources match the student's location (India).
- **Data Structures & Algorithms (DSA)**: Daily practice of DSA and core problem-solving is emphasized for fresher hiring selections (appearing in several sources: [https://hiredoor.in/jobs/backend-developer-intern-java--543fcf](https://hiredoor.in/jobs/backend-developer-intern-java--543fcf), [https://www.instagram.com/reel/DgkfpfjhS6D](https://www.instagram.com/reel/DgkfpfjhS6D)). Sources match the student's location (India).

## Your existing strengths
The student's current skills—JavaScript, Node.js, Express, and MongoDB—directly align with the observed JavaScript/Node.js backend stack requirements in the Indian job market.

## Skill gaps and priorities
- **Git and GitHub version control**: High. Observed in sources ([https://in.indeed.com/q-entry-level-backend-python-jobs.html](https://in.indeed.com/q-entry-level-backend-python-jobs.html), [https://www.instagram.com/reel/DgkfpfjhS6D](https://www.instagram.com/reel/DgkfpfjhS6D)) as a fundamental prerequisite for applying to fresher roles.
- **Authentication and Security (JWT/Sessions)**: High. Observed in sources ([https://www.intervue.io/blog/backend-developer-salary-india](https://www.intervue.io/blog/backend-developer-salary-india)) as a critical component of a solid backend project.
- **API Deployment and Cloud Hosting**: Medium. Observed in sources ([https://www.intervue.io/blog/backend-developer-salary-india](https://www.intervue.io/blog/backend-developer-salary-india)) as a required capability for showcasing deployable backend APIs.
- **Data Structures & Algorithms (DSA)**: High. Observed in sources ([https://hiredoor.in/jobs/backend-developer-intern-java--543fcf](https://hiredoor.in/jobs/backend-developer-intern-java--543fcf), [https://www.instagram.com/reel/DgkfpfjhS6D](https://www.instagram.com/reel/DgkfpfjhS6D)) as essential for clearing fresher technical screening rounds.

## Learning roadmap (4 weeks)
### Week 1
- **Focus**: Git version control, GitHub workflows, and core Express/Node.js architecture hardening.
- **Tasks**:
  1. Initialize Git repositories for existing Express projects and practice branching, committing, and merging.
  2. Implement robust input validation (using libraries like Joi or Express-Validator) and global error-handling middleware in Express.
  3. Structure an MVC (Model-View-Controller) architecture cleanly for Node/Express applications.
- **Checkpoint**: A clean, modular Express boilerplate pushed to a public GitHub repository with detailed documentation in a `README.md`.

### Week 2
- **Focus**: Authentication, Authorization, and Data Security.
- **Tasks**:
  1. Implement user signup and login routes using bcrypt for password hashing.
  2. Issue and verify JSON Web Tokens (JWT) or secure HTTP-only cookies for protected routes.
  3. Add role-based access control (RBAC) middleware to restrict specific endpoints.
- **Checkpoint**: A fully authenticated Express and MongoDB API tested successfully via Postman or cURL.

### Week 3
- **Focus**: Deployment, Environment Configuration, and Basic Testing.
- **Tasks**:
  1. Configure environment variables securely using `dotenv` for production and development splits.
  2. Deploy the backend API and connect MongoDB Atlas to a cloud hosting platform (such as Render, Vercel, or Railway).
  3. Write basic unit or integration tests for core API endpoints using Jest or Supertest.
- **Checkpoint**: A live, public URL of the backend API responding correctly to HTTP requests with a cloud database.

### Week 4
- **Focus**: DSA problem-solving and Portfolio polishing.
- **Tasks**:
  1. Solve 15–20 foundational array, string, and hash map problems on coding platforms to prepare for fresher technical screenings.
  2. Package projects with professional documentation, clear API endpoint descriptions, and architecture diagrams.
  3. Clean up the GitHub profile and align resume highlights with backend project deliverables.
- **Checkpoint**: A finalized portfolio of 2 deployed, authenticated GitHub projects and a completed DSA preparation log.

## Project recommendations
- **Task Management & Collaboration REST API**: A secure backend service where users can register, log in, create projects, and manage tasks. It incorporates Express, MongoDB, JWT authentication, role-based permissions, and input validation, fully deployed on a cloud platform.
- **E-Commerce Product and Order Management Service**: A backend system featuring product catalog filtering, user carts, order placement linked to MongoDB, and secure checkout simulation endpoints. This directly targets the requirement for robust database operations and practical API design.

## Sources
- [https://www.intervue.io/blog/backend-developer-salary-india](https://www.intervue.io/blog/backend-developer-salary-india)
- [https://techreferrals.in/jobs/backend-developer](https://techreferrals.in/jobs/backend-developer)
- [https://hiredoor.in/jobs/backend-developer-intern-java--543fcf](https://hiredoor.in/jobs/backend-developer-intern-java--543fcf)
- [https://in.indeed.com/q-entry-level-backend-python-jobs.html](https://in.indeed.com/q-entry-level-backend-python-jobs.html)
- [https://www.instagram.com/reel/DgkfpfjhS6D](https://www.instagram.com/reel/DgkfpfjhS6D)

</blockquote>

</details>

<details>
<summary><b>3. AI Engineer, no AI skills</b> · HTTP 200</summary>

**Request**

```json
{
  "targetRole": "AI Engineer",
  "currentSkills": [],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

**Response** (`200`), rendered

<blockquote>

## Market requirements (observed in sources)
- **Python programming**: Appeared in several sources (`https://wininlifeacademy.com/blog/ai-jobs-for-freshers-in-india`, `https://www.brightinfonet.com/insights/ai-ml-jobs-for-freshers-india`, `https://aiiispune.org/blogs/how-ai-engineers-are-hired-india-2026`, `https://www.weekday.works/post/ai-engineer-roadmap`).
- **SQL and data handling**: Appeared in several sources (`https://wininlifeacademy.com/blog/ai-jobs-for-freshers-in-india`, `https://www.brightinfonet.com/insights/ai-ml-jobs-for-freshers-india`, `https://aiiispune.org/blogs/how-ai-engineers-are-hired-india-2026`, `https://www.weekday.works/post/ai-engineer-roadmap`).
- **Git and version control / command line**: Appeared in several sources (`https://www.brightinfonet.com/insights/ai-ml-jobs-for-freshers-india`, `https://aiiispune.org/blogs/how-ai-engineers-are-hired-india-2026`, `https://www.weekday.works/post/ai-engineer-roadmap`).
- **LLM APIs and Retrieval-Augmented Generation (RAG)**: Appeared in several sources (`https://wininlifeacademy.com/blog/ai-jobs-for-freshers-in-india`, `https://www.brightinfonet.com/insights/ai-ml-jobs-for-freshers-india`, `https://kalvium.com/blog/ai-engineer-india-skill-stack`).
- **Machine Learning fundamentals (TensorFlow / PyTorch)**: Appeared in several sources (`https://wininlifeacademy.com/blog/ai-jobs-for-freshers-in-india`, `https://aiiispune.org/blogs/how-ai-engineers-are-hired-india-2026`).
- **Practical portfolio projects / evaluation**: Appeared in several sources (`https://www.brightinfonet.com/insights/ai-ml-jobs-for-freshers-india`, `https://kalvium.com/blog/ai-engineer-india-skill-stack`, `https://www.weekday.works/post/ai-engineer-roadmap`).

*Location match*: The sources specifically address the job market for freshers in India, citing roles and salary ranges (such as ₹6–14 LPA) for AI and applied AI engineers.

## Your existing strengths
The student listed no skills (`(none listed)`), meaning they are starting fresh from fundamentals.

## Skill gaps and priorities
- **Python Programming**: High priority — Observed in sources as the fundamental language required for all AI and software development roles.
- **SQL & Data Basics**: High priority — Observed in sources as essential for handling database queries and company data.
- **Git & Version Control**: Medium priority — Observed in sources as necessary for professional code management and sharing portfolio projects.
- **LLM APIs & RAG Concepts**: High priority — Observed in sources as the core practical stack for applied AI engineer and fresher roles in India.
- **Machine Learning Fundamentals (TensorFlow/PyTorch)**: Medium priority — Observed in sources as foundational knowledge for understanding models and data preprocessing.

## Learning roadmap (4 weeks)
### Week 1
- **Focus**: Python Programming Fundamentals & Git Basics
- **Tasks**: 
  1. Learn variables, data types, functions, control flow, and error handling in Python.
  2. Install Git, learn basic command-line navigation, and make your first commits to GitHub.
  3. Write small command-line utility scripts to practice logic and debugging.
- **Checkpoint**: A GitHub repository containing at least three working Python scripts and a clean README file.

### Week 2
- **Focus**: SQL Databases & Data Handling
- **Tasks**: 
  1. Learn basic relational database concepts, tables, and schemas.
  2. Practice SQL queries: `SELECT`, `WHERE`, `JOIN`, `GROUP BY`, and aggregations.
  3. Write a Python script that connects to an SQLite database, inserts records, and queries data.
- **Checkpoint**: A functional local database project with documented queries and a Python integration script.

### Week 3
- **Focus**: Introduction to Machine Learning & Core Math Concepts
- **Tasks**: 
  1. Study foundational math concepts: vectors, matrices, dot products, and basic probability.
  2. Learn machine learning terminology: features, labels, training vs. testing, loss functions, and gradients.
  3. Explore introductory Python ML libraries (scikit-learn or basic PyTorch tensors) on a structured dataset.
- **Checkpoint**: A simple predictive script using scikit-learn or PyTorch on a public dataset with evaluated accuracy metrics.

### Week 4
- **Focus**: LLM APIs, Prompts, and RAG Basics
- **Tasks**: 
  1. Learn how to call external Large Language Model APIs using Python (e.g., OpenAI, Anthropic, or open-source equivalents).
  2. Understand how embeddings work and how to implement basic text search.
  3. Build a simple Retrieval-Augmented Generation (RAG) prototype that answers questions over local text files.
- **Checkpoint**: A working command-line or local web prototype (using Streamlit or Flask) that queries documents via an LLM API.

## Project recommendations
1. **Local Knowledge Assistant (RAG Application)**: A Python application that ingests local documents or FAQs, generates vector embeddings, and answers user queries using an LLM API with proper source citation. This directly targets the high-demand applied AI engineer role for freshers.
2. **Database-backed Analytics Assistant**: A project where users input natural language questions, which are translated via Python and an LLM into SQL queries, executed on a local database, and returned as summarized insights. This bridges SQL, Python, and LLM API skills.

## Sources
- https://wininlifeacademy.com/blog/ai-jobs-for-freshers-in-india
- https://www.brightinfonet.com/insights/ai-ml-jobs-for-freshers-india
- https://aiiispune.org/blogs/how-ai-engineers-are-hired-india-2026
- https://kalvium.com/blog/ai-engineer-india-skill-stack
- https://www.weekday.works/post/ai-engineer-roadmap

</blockquote>

</details>

<details>
<summary><b>4. Different location (Germany)</b> · HTTP 200</summary>

**Request**

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": [
    "Java",
    "Spring Boot",
    "SQL"
  ],
  "experienceLevel": "Junior",
  "location": "Germany"
}
```

**Response** (`200`), rendered

<blockquote>

## Market requirements (observed in sources)
- **Java / Spring (or Spring Boot)**: Appeared in several sources (e.g., Nova Search and Aviral Kapoor's market analysis) as a strong demand area for backend engineering in Germany. Sources match the student's location. URLs: [https://www.nova-search.com/en/blog/backend-entwickler-gehalt-deutschland-2026](https://www.nova-search.com/en/blog/backend-entwickler-gehalt-deutschland-2026), [https://www.instagram.com/reel/DTnCyD9jEH2](https://www.instagram.com/reel/DTnCyD9jEH2).
- **Relational Databases / SQL**: Mentioned in one source regarding backend web application development (e.g., database programming with MySQL). Sources match the student's location. URL: [https://en.devjobs.de/jobs/junior-job-level-laravel](https://en.devjobs.de/jobs/junior-job-level-laravel).
- **API Development & RESTful principles**: Appeared in several sources covering backend web services and API optimization. Sources match the student's location. URLs: [https://www.indeed.com/q-germany-c%23-l-remote-jobs.html](https://www.indeed.com/q-germany-c%23-l-remote-jobs.html), [https://en.devjobs.de/jobs/junior-job-level-laravel](https://en.devjobs.de/jobs/junior-job-level-laravel).
- **Version Control (Git) & Tooling**: Mentioned in one source as standard tooling for application development. Sources match the student's location. URL: [https://www.indeed.com/q-germany-c%23-l-remote-jobs.html](https://www.indeed.com/q-germany-c%23-l-remote-jobs.html).

## Your existing strengths
The student's current skills in Java, Spring Boot, and SQL directly align with the core enterprise backend stack observed in the German market.

## Skill gaps and priorities
- **REST API design and documentation (OpenAPI/Swagger)**: High - Observed in sources requiring robust web services and API connectivity.
- **Version Control & CI/CD basics (Git, GitHub Actions)**: Medium - Observed in sources highlighting standard development tooling and deployment workflows.
- **Automated Testing (JUnit, Mockito)**: High - Recommendation to ensure production-readiness for junior Spring Boot applications.
- **Containerization (Docker basics)**: Medium - Recommendation to match modern deployment standards for Java backend services.

## Learning roadmap (4 weeks)
### Week 1
- **Focus**: Advanced Spring Boot REST APIs & Validation
- **Tasks**: 
  1. Build a production-ready REST controller using Spring MVC with proper HTTP status codes.
  2. Implement request validation using Jakarta Bean Validation (`@Valid`).
  3. Add global exception handling using `@ControllerAdvice`.
- **Checkpoint**: A running Spring Boot application exposing 3+ validated REST endpoints with clean JSON error responses.

### Week 2
- **Focus**: Database Integration & Persistence with Spring Data JPA
- **Tasks**:
  1. Connect your Spring Boot application to a PostgreSQL or MySQL database using Spring Data JPA.
  2. Define entity relationships (One-to-Many, Many-to-Many) and custom repository queries.
  3. Implement database migrations using Flyway or Liquibase.
- **Checkpoint**: End-to-end CRUD application persisting data reliably into a relational database with automated migration scripts.

### Week 3
- **Focus**: Testing & Quality Assurance
- **Tasks**:
  1. Write unit tests for service layers using JUnit 5 and Mockito.
  2. Write integration tests for REST endpoints using `@SpringBootTest` and MockMvc.
  3. Set up basic API documentation using springdoc-openapi (Swagger).
- **Checkpoint**: Test suite achieving over 70% code coverage with an accessible interactive Swagger UI documentation page.

### Week 4
- **Focus**: Containerization & Portfolio Polish
- **Tasks**:
  1. Write a `Dockerfile` to containerize your Spring Boot application.
  2. Use Docker Compose to spin up your application alongside its database container.
  3. Clean up your GitHub repository with a professional README detailing setup instructions.
- **Checkpoint**: Fully containerized application running locally via Docker Compose, backed by clean code on GitHub.

## Project recommendations
- **Inventory & Order Management System**: A backend service built with Java and Spring Boot that manages products, categories, and customer orders. It utilizes Spring Data JPA for SQL interactions, exposes documented REST APIs, and includes comprehensive JUnit/Mockito unit tests.
- **Task Management REST API with Docker**: A secure RESTful API for tracking team tasks and projects. Features relational database storage, automated Flyway migrations, input validation, global exception handling, and a complete Docker setup for local deployment.

## Sources
- [https://www.nova-search.com/en/blog/backend-entwickler-gehalt-deutschland-2026](https://www.nova-search.com/en/blog/backend-entwickler-gehalt-deutschland-2026)
- [https://www.indeed.com/q-germany-c%23-l-remote-jobs.html](https://www.indeed.com/q-germany-c%23-l-remote-jobs.html)
- [https://www.instagram.com/reel/DTnCyD9jEH2](https://www.instagram.com/reel/DTnCyD9jEH2)
- [https://en.devjobs.de/jobs/junior-job-level-laravel](https://en.devjobs.de/jobs/junior-job-level-laravel)

</blockquote>

</details>

<details>
<summary><b>5. Search failure (server started with npm run start:search-fail)</b> · HTTP 200</summary>

**Request**

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": [
    "JavaScript",
    "Node.js",
    "Express",
    "MongoDB"
  ],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

**Response** (`200`), rendered

<blockquote>

> **Search status:** live web search failed or returned no results for this request, so nothing below is backed by retrieved sources. Treat it as general guidance and check it against current job postings before relying on it.

## Market requirements (observed in sources)
Live evidence is insufficient because the search service failed (HTTP 401). No market claims can be made from search data. General industry expectations for fresher backend developers in India typically involve proficiency in JavaScript/Node.js, Express, databases like MongoDB or SQL, RESTful APIs, version control (Git), and basic cloud/deployment awareness.

## Your existing strengths
The student already possesses a strong foundation in the MERN stack ecosystem:
- JavaScript
- Node.js
- Express
- MongoDB

These skills align well with standard entry-level backend requirements in the industry.

## Skill gaps and priorities
- **Git & Version Control** (High priority): Recommendation — Essential for team collaboration and code management in any software role.
- **SQL / Relational Databases (PostgreSQL/MySQL)** (Medium priority): Recommendation — Most production environments utilize both NoSQL and relational databases.
- **RESTful API Design & Testing (Postman)** (High priority): Recommendation — Crucial for building and verifying robust backend endpoints.
- **Basic Testing (Jest/Mocha)** (Low priority): Recommendation — Helps ensure code reliability and is increasingly valued in professional workflows.

## Learning roadmap (4 weeks)
### Week 1
- **Focus:** Git, GitHub, and Advanced Express Routing
- **Tasks:** 
  1. Learn core Git commands (commit, push, pull, branch, merge) and publish a repository on GitHub.
  2. Structure an Express application cleanly using MVC (Model-View-Controller) architecture.
  3. Implement robust input validation using libraries like Joi or Express-Validator.
- **Checkpoint:** Push a structured Express project with proper Git branching and commit history to GitHub.

### Week 2
- **Focus:** Relational Databases (SQL) and Integration
- **Tasks:**
  1. Learn SQL fundamentals (joins, indexing, basic queries) using PostgreSQL or MySQL.
  2. Connect a Node.js application to a SQL database using an ORM like Prisma or Sequelize.
  3. Compare schema design in MongoDB versus relational SQL databases.
- **Checkpoint:** Build a small Node.js service that performs CRUD operations on a PostgreSQL database.

### Week 3
- **Focus:** Authentication, Security, and API Testing
- **Tasks:**
  1. Implement secure user authentication using JSON Web Tokens (JWT) and bcrypt for password hashing.
  2. Add basic security middleware (Helmet, CORS, rate limiting) to the Express app.
  3. Write and document API endpoints using Postman.
- **Checkpoint:** Successfully secure routes with JWT middleware and test all endpoints via a Postman collection.

### Week 4
- **Focus:** Deployment, Error Handling, and Portfolio Polish
- **Tasks:**
  1. Implement centralized error handling middleware in Express.
  2. Deploy a backend service to a free cloud host (such as Render or Railway).
  3. Write a comprehensive README.md detailing setup instructions and API documentation for your projects.
- **Checkpoint:** A fully functional, deployed backend API accessible via a public URL with clean documentation.

## Project recommendations
1. **E-Commerce Backend API:** Build a robust backend featuring user authentication (JWT), product catalog management with MongoDB/PostgreSQL, cart handling, and integrated order processing. Sized appropriately for a fresher to demonstrate database modeling and API security.
2. **Task Management & Collaboration Tool:** Create a backend that supports team workspaces, task assignments, role-based access control, and real-time or REST-based status updates. This project highlights relational data mapping and advanced middleware usage.

## Sources
No sources retrieved.

</blockquote>

</details>

<details>
<summary><b>6. Missing targetRole</b> · HTTP 400</summary>

**Request**

```json
{
  "currentSkills": [
    "JavaScript"
  ],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

**Response** (`400`), rendered

```json
{
  "error": "\"targetRole\" is required."
}
```

</details>

<details>
<summary><b>7. Bonus: weeksAvailable 8</b> · HTTP 200</summary>

**Request**

```json
{
  "targetRole": "Full Stack Developer",
  "currentSkills": [
    "JavaScript",
    "React",
    "Node.js"
  ],
  "experienceLevel": "Fresher",
  "location": "India",
  "weeksAvailable": 8
}
```

**Response** (`200`), rendered

<blockquote>

## Market requirements (observed in sources)
- **JavaScript & TypeScript:** Appeared in several sources (e.g., Bain & Company job listing, DevsUnite roadmap) as a fundamental core language requirement for modern full-stack roles. Matching location: India. Source URLs: [https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026](https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026), [https://devsunite.com/blog/full-stack-developer-roadmap-2026](https://devsunite.com/blog/full-stack-developer-roadmap-2026).
- **React & Vite:** Appeared in several sources (e.g., Bain & Company job listing, Intervue salary guide) as a primary frontend framework requirement, particularly for MERN stack roles. Matching location: India. Source URLs: [https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026](https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026), [https://www.intervue.io/blog/full-stack-developer-salary-india](https://www.intervue.io/blog/full-stack-developer-salary-india).
- **Node.js & REST APIs:** Appeared in several sources (e.g., Bain & Company job listing, Intervue salary guide) as a backend requirement for handling server-side logic and API integration. Matching location: India. Source URLs: [https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026](https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026), [https://www.intervue.io/blog/full-stack-developer-salary-india](https://www.intervue.io/blog/full-stack-developer-salary-india).
- **Git & Version Control:** Mentioned in one source (Bain & Company job listing) as a necessary engineering skill. Matching location: India. Source URL: [https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026](https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026).
- **Databases (MongoDB / PostgreSQL):** Mentioned in one source (Intervue salary guide) as part of the standard MERN/full-stack requirement for fresher employability. Matching location: India. Source URL: [https://www.intervue.io/blog/full-scan-developer-salary-india](https://www.intervue.io/blog/full-stack-developer-salary-india).

## Your existing strengths
The student's current skills—JavaScript, React, and Node.js—directly align with the core components of the MERN stack, which multiple sources identify as a high-demand tech stack for freshers in India.

## Skill gaps and priorities
- **Databases (MongoDB / PostgreSQL):** High priority. Observed in sources as a key pillar for full-stack applications.
- **Git & Version Control:** High priority. Observed in sources as a fundamental requirement for software development workflows.
- **TypeScript & Tailwind CSS:** Medium priority. Observed in sources in active job postings for product companies and startups in India.
- **Deployment & Cloud Basics:** Low priority. Recommendation to make portfolio projects visible and accessible to recruiters.

## Learning roadmap (8 weeks)
### Week 1
- **Focus:** Git, GitHub & Version Control Basics
- **Tasks:** Learn basic Git commands (init, add, commit, push, pull, branches); set up a professional GitHub profile; push an existing React/Node project with a proper README.
- **Checkpoint:** Successfully manage repository history and collaborate on a test repo using feature branches.

### Week 2
- **Focus:** NoSQL Database Integration (MongoDB & Mongoose)
- **Tasks:** Set up MongoDB Atlas cluster; learn Mongoose schemas, models, and CRUD operations; connect your Node.js/Express backend to MongoDB.
- **Checkpoint:** A backend server that successfully saves, updates, and retrieves data from a cloud database.

### Week 3
- **Focus:** Advanced REST APIs & Authentication
- **Tasks:** Implement robust error handling in Express; secure endpoints with JWT (JSON Web Tokens) and bcrypt password hashing; structure clean routes and controllers.
- **Checkpoint:** Authenticated user registration and login endpoints working securely end-to-end.

### Week 4
- **Focus:** Frontend-Backend Integration & State Management
- **Tasks:** Connect your React frontend to your Node/Express API using Axios or Fetch; manage loading states, errors, and user sessions on the client side.
- **Checkpoint:** A fully functional full-stack app where frontend user actions dynamically update the backend database.

### Week 5
- **Focus:** Styling & Modern UI Frameworks (Tailwind CSS)
- **Tasks:** Integrate Tailwind CSS into your React project; build responsive, mobile-friendly layouts; practice modern component styling.
- **Checkpoint:** Transform an unstyled application into a clean, professional, responsive user interface.

### Week 6
- **Focus:** TypeScript Fundamentals
- **Tasks:** Learn basic TypeScript types, interfaces, and generics; migrate core JavaScript functions and React components to TypeScript (.tsx / .ts).
- **Checkpoint:** A small React component tree fully typed without compilation errors.

### Week 7
- **Focus:** Testing, Polish & Documentation
- **Tasks:** Write basic API tests using Postman; clean up codebases, fix bugs, and write comprehensive documentation in your project README files.
- **Checkpoint:** Postman collection documenting all backend routes with successful test responses.

### Week 8
- **Focus:** Deployment & Portfolio Preparation
- **Tasks:** Deploy your backend to a platform like Render or Railway; deploy your frontend to Vercel or Netlify; link your deployed apps and GitHub repositories on your portfolio resume.
- **Checkpoint:** Two fully deployed, live full-stack web applications accessible via public URLs.

## Project recommendations
- **Full-Stack Task & Project Management App:** A web application featuring user authentication (JWT), task creation/assignment, status boards, and a MongoDB backend integrated with a responsive React and Tailwind CSS frontend. This directly addresses core MERN stack requirements observed in the job market.
- **E-Commerce Storefront with Product Catalog:** A mini e-commerce project featuring product browsing, search/filtering, cart management, and secured user checkout routes connected to a REST API and database, demonstrating production-level patterns for freshers.

## Sources
- [https://in.indeed.com/q-full-stack-developer-fresher-0-1-year-jobs.html](https://in.indeed.com/q-full-stack-developer-fresher-0-1-year-jobs.html)
- [https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026](https://campustodrive.com/job/bain-company-associate-full-stack-developer-peg-2026)
- [https://www.intervue.io/blog/full-stack-developer-salary-india](https://www.intervue.io/blog/full-stack-developer-salary-india)
- [https://devsunite.com/blog/full-stack-developer-roadmap-2026](https://devsunite.com/blog/full-stack-developer-roadmap-2026)
- [https://www.instagram.com/reel/Dgfl-hfhK1_](https://www.instagram.com/reel/Dgfl-hfhK1_)

</blockquote>

</details>

<details>
<summary><b>8. Invalid weeksAvailable (0)</b> · HTTP 400</summary>

**Request**

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": [
    "Node.js"
  ],
  "experienceLevel": "Fresher",
  "location": "India",
  "weeksAvailable": 0
}
```

**Response** (`400`), rendered

```json
{
  "error": "\"weeksAvailable\" must be an integer from 1 to 52."
}
```

</details>

<details>
<summary><b>9. currentSkills is not an array</b> · HTTP 400</summary>

**Request**

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": "JavaScript, Node.js",
  "experienceLevel": "Fresher",
  "location": "India"
}
```

**Response** (`400`), rendered

```json
{
  "error": "\"currentSkills\" must be an array of strings."
}
```

</details>

---

## Bonus: weeksAvailable

> [!TIP]
> **Implemented.** Send an optional `weeksAvailable` and the roadmap adapts to it.

```json
{
  "targetRole": "Full Stack Developer",
  "currentSkills": ["JavaScript", "React", "Node.js"],
  "experienceLevel": "Fresher",
  "location": "India",
  "weeksAvailable": 8
}
```

- Validated before any model call: it must be a JSON integer from 1 to 52. `0`, `-1`, `2.5`, `"8"`, `53` and `null` all return `400`. Leaving it out means 4 weeks.
- The prompt asks for exactly that many `### Week k` headings. Plans longer than 12 weeks group weeks (`### Weeks 1-4`) so the answer stays readable.
- The structure check verifies that the roadmap covers weeks 1 to N exactly once; if not, the answer is revised once.
- The plan length is part of the cache key, so a 4-week and an 8-week plan for the same profile are cached separately.

---

## Requirements checklist

- [x] LangChain `createAgent()` with Gemini and Tavily Search, model and tool created once
- [x] Required fields validated; `currentSkills` must be an array of strings, empty allowed
- [x] Researches current requirements before market claims (prompt + retry + no-evidence fallback in code)
- [x] Compares findings with the student's skills and location
- [x] No fabricated vacancies, statistics or links (prompt rules + URL verification in code)
- [x] Insufficient evidence and search failure disclosed
- [x] Only the final agent text returned, in the `response` field
- [x] Response covers market requirements, strengths, gaps and priorities, a 4-week roadmap, projects and retrieved source URLs
- [x] **Bonus:** `weeksAvailable` validated and roadmap adapted
- [x] `.env.example`, README, demo script and Postman collection
- [ ] At least five live requests with screenshots and terminal logs showing tool execution

<details>
<summary><b>What the 194 offline tests cover</b></summary>

<br/>

- Every `400` case (missing, `null`, wrong type, empty, whitespace-only and too-long fields; `currentSkills` not an array, with a non-string, blank or too-long skill, or more than 30 items; `weeksAvailable` `0`, `-1`, `2.5`, `"8"`, `53`, `null` and other non-integers; non-object body; no body; malformed JSON), each confirming the agent is never called
- `413` for oversized bodies; `404` JSON for unknown routes
- `502` when the agent throws, returns an empty answer, ends on a tool call or returns nothing, and when the deadline passes (the abort signal is checked), with no error details leaked
- The `200` response shape: only `response`, no tool calls or tool output
- URL guard: invented bare and Markdown links removed, retrieved links kept despite small formatting differences, retrieved URLs listed when none are cited
- Zero-search path: retry with a firmer instruction, then the no-evidence disclosure
- Search failure: full and partial failure notices; Tavily errors returned to the model as a tool result
- Structure check and revision: missing sections, wrong week counts, grouped weeks for long plans, revision used once, first answer kept when the revision fails
- Cache: a repeated (case- and order-insensitive) profile served without a second agent run; ungrounded answers not cached; plan length in the key
- Profile fencing and delimiter neutralisation; system prompt rules
- The real agent (`createAgent`, `TavilySearch`, middleware) with a scripted fake model and fake Tavily client: parallel searches and the exact live trace, fixed Tavily options, the 3-search budget across runs, the model-call limit, and search-failure disclosure
- The Tavily client: request format, per-call timeout, short error messages that never include the key
- Config loading: required variables, defaults, invalid values, keys never in error messages

</details>
