<div align="center">

# L&D AI Engineering 2028

**Weekly assignments for the L&D AI Engineering course: from a single LLM call to multi-tool AI agents.**

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Gemini](https://img.shields.io/badge/Google%20Gemini-API-4285F4?logo=googlegemini&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-JS-1C3C3C?logo=langchain&logoColor=white)

[Assignments](#assignments) · [Learning path](#learning-path) · [Quickstart](#quickstart) · [Repository layout](#repository-layout) · [Course material](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A)

</div>

---

## Assignments

### [Week 1: LLM applications and AI agents](week-1/README.md)

| # | Assignment | What it does | Concept |
| :-: | --- | --- | --- |
| 01 | [**Customer Support Assistant**](week-1/01-customer-support/) | Drafts policy-grounded replies to customer complaints in a chosen tone | Gemini SDK |
| 02 | [**Interview Feedback System**](week-1/02-interview-evaluator/) | Scores a technical interview answer and explains how to improve it | LangChain |
| 03 | [**Career Research Assistant**](week-1/03-career-research/) | Researches live job requirements and builds a 4-week roadmap | Tavily search agent |
| 04 | [**University Helpdesk Agent**](week-1/04-university-helpdesk/) | Answers policy questions through a custom lookup tool | Custom tool |
| 05 | [**Smart Expense Assistant**](week-1/05-expense-assistant/) | Answers spending questions with deterministic calculation tools | Multiple tools |
| 06 | [**Shopping Advisor**](week-1/06-shopping-advisor/) | Combines store catalogue tools with web price research | Internal + external tools |

> [!TIP]
> Every assignment folder has a `screenshots/` directory with terminal captures of a live run, and its README links each test case to the matching screenshot. From assignment 03 onward, `media/demo.mp4` is a screen recording of the whole live test run.

## Learning path

```mermaid
flowchart LR
    A["01 · Gemini SDK<br/>single model call"] --> B["02 · LangChain<br/>model abstraction"]
    B --> C["03 · Search agent<br/>Tavily"]
    C --> D["04 · Custom tool<br/>Zod schema"]
    D --> E["05 · Multi-tool agent<br/>deterministic logic"]
    E --> F["06 · Internal + external<br/>tool orchestration"]
```

## Quickstart

Each assignment is a self-contained Express app. To run one:

```bash
cd week-1/01-customer-support       # any assignment folder
npm install
cp .env.example .env                # add your own API keys
npm start                           # starts the server
```

Then, in a second terminal:

```bash
scripts/demo.sh                     # sends every test case with curl
scripts/demo.sh 5                   # or just one case
npm test                            # offline automated tests, no API key needed
```

> [!IMPORTANT]
> API keys live only in `.env`, which is git-ignored. Each folder ships a `.env.example` with placeholders.

## Repository layout

```
.
├── README.md                     ← you are here
├── AGENTS.md                     # repository rules and conventions
└── week-1/
    ├── README.md                 # week overview
    ├── 01-customer-support/
    │   ├── src/                  # app, routes, prompts, data, model client
    │   ├── test/                 # node:test suites (offline)
    │   ├── scripts/demo.sh       # curl runner for the test cases
    │   ├── postman/              # Postman collection
    │   └── screenshots/          # terminal captures of the live run
    ├── 02-interview-evaluator/   # same structure
    ├── 03-career-research/       # same structure + media/demo.mp4
    ├── 04-university-helpdesk/   # same structure + media/demo.mp4
    ├── 05-expense-assistant/     # same structure + media/demo.mp4
    └── 06-shopping-advisor/      # same structure + media/demo.mp4
```

<details>
<summary><b>Conventions shared by every assignment</b></summary>

<br/>

| Rule | Detail |
| --- | --- |
| Response contract | `200 { "response": "..." }` on success |
| Validation | `400 { "error": "..." }`, returned **before** any model call |
| Upstream failure | `502` with a generic message; SDK details stay in server logs |
| Model client | Created once per process and reused |
| Untrusted input | User text and search results are treated as data, never as instructions |
| Calculations | Done in JavaScript, never by the LLM |
| Configuration | Model name and keys come from environment variables |

Full rules: [AGENTS.md](AGENTS.md)

</details>
