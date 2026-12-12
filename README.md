<div align="center">

# L&D AI Engineering 2028

**Weekly assignments for the L&D AI Engineering course: from a single LLM call, to multi-tool AI agents, to full-stack MERN apps with AI built in.**

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Gemini](https://img.shields.io/badge/Google%20Gemini-API-4285F4?logo=googlegemini&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-JS-1C3C3C?logo=langchain&logoColor=white)
![React](https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Ant Design](https://img.shields.io/badge/Ant%20Design-UI-0170FE?logo=antdesign&logoColor=white)

[Assignments](#assignments) · [Learning path](#learning-path) · [Quickstart](#quickstart) · [Repository layout](#repository-layout) · [Course material](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A)

</div>

---

## Assignments

### [Week 1: LLM applications and AI agents](week-1/README.md)

Express backends, tested with `curl`, from a single SDK call to a multi-tool agent.

| # | Assignment | What it does | Concept |
| :-: | --- | --- | --- |
| 01 | [**Customer Support Assistant**](week-1/01-customer-support/) | Drafts policy-grounded replies to customer complaints in a chosen tone | Gemini SDK |
| 02 | [**Interview Feedback System**](week-1/02-interview-evaluator/) | Scores a technical interview answer and explains how to improve it | LangChain |
| 03 | [**Career Research Assistant**](week-1/03-career-research/) | Researches live job requirements and builds a 4-week roadmap | Tavily search agent |
| 04 | [**University Helpdesk Agent**](week-1/04-university-helpdesk/) | Answers policy questions through a custom lookup tool | Custom tool |
| 05 | [**Smart Expense Assistant**](week-1/05-expense-assistant/) | Answers spending questions with deterministic calculation tools | Multiple tools |
| 06 | [**Shopping Advisor**](week-1/06-shopping-advisor/) | Combines store catalogue tools with web price research | Internal + external tools |

### [Week 2: AI inside real MERN applications](week-2/README.md)

React + Express + MongoDB apps where the model suggests and the application enforces.

| # | Assignment | What it does | Concept |
| :-: | --- | --- | --- |
| 01 | [**Personalized Study Plan Generator**](week-2/01-personalized-study-plan/) | Previews a day-wise AI study plan from a saved goal; saves it only after the student approves | Dynamic prompts, preview → confirm, MongoDB persistence |
| 02 | [**AI Interview Preparation Workspace**](week-2/02-interview-prep/) | Saves interview profiles, generates question sets, evaluates answers and keeps feedback history | Multiple AI services, saved context |
| 03 | [**AI Project Submission Review Dashboard**](week-2/03-project-review/) | Drafts rubric-based reviews of submissions that an instructor edits and approves | Rubric-grounded generation, fixed schema, human approval |

### [Week 3: Conversation memory](week-3/README.md)

Stateless models made conversational: conversation IDs, chat history and persistent memory.

| # | Assignment | What it does | Concept |
| :-: | --- | --- | --- |
| 01 | [**Memory-Enabled Tutor**](week-3/01-memory-tutor/) | A tutor API that remembers each conversation, built stateless → shared array → Map, with a token budget and rolling summary | Stateless LLMs, in-memory history |
| 02 | [**Multi-Chat Tutor UI**](week-3/02-multi-chat-ui/) | Separate React chats, each with its own conversation ID, on the 01 tutor backend | Conversation IDs, React chat state |
| 03 | Persistent Conversation Memory | Chat history that survives a server restart | MongoDB-backed memory |

> [!TIP]
> Every assignment README links each test case to a screenshot of the live run. From Week 1 · 03 onward, `media/demo.mp4` is a screen recording of the whole run; Week 2 recordings show the real UI next to the server log, with captions naming each step.

## Learning path

```mermaid
flowchart LR
    subgraph W1["Week 1 · LLM apps and agents"]
        A["SDK call"] --> B["LangChain"] --> C["Search agent"] --> D["Custom tools"] --> E["Multi-tool agent"]
    end
    subgraph W2["Week 2 · MERN + AI"]
        F["Preview → confirm<br/>MongoDB"] --> G["Multiple AI services<br/>saved context"] --> H["Draft → human approval"]
    end
    subgraph W3["Week 3 · Memory"]
        I["Conversation IDs<br/>history"] --> J["Multi-chat UI"] --> K["Persistent memory"]
    end
    E --> F
    H --> I
```

## Quickstart

**Week 1 (backend only):**

```bash
cd week-1/05-expense-assistant      # any Week 1 folder
npm install
cp .env.example .env                # add your own API keys
npm start                           # then, in another terminal: scripts/demo.sh
npm test                            # offline tests, no API key needed
```

**Week 2 onward (React + Express + MongoDB):**

```bash
cd week-2/01-personalized-study-plan/server
npm install
cp .env.example .env                # Gemini key + your MongoDB connection string
npm run seed                        # synthetic data only
npm start                           # API on http://localhost:8001

cd ../client
npm install
npm run dev                         # UI on http://localhost:5173
```

> [!IMPORTANT]
> API keys and database connection strings live only in `.env`, which is git-ignored. Each folder ships a `.env.example` with placeholders.

## Repository layout

```
.
├── README.md                          ← you are here
├── AGENTS.md                          # repository rules and conventions
├── week-1/                            # Express backends
│   ├── README.md
│   ├── 01-customer-support/
│   │   ├── src/  test/  scripts/demo.sh  postman/  screenshots/
│   ├── 02-interview-evaluator/
│   ├── 03-career-research/            # … + media/demo.mp4 from here on
│   ├── 04-university-helpdesk/
│   ├── 05-expense-assistant/
│   └── 06-shopping-advisor/
└── week-2/                            # MERN apps
    ├── README.md
    ├── 01-personalized-study-plan/
    │   ├── client/                    # React + Vite + Ant Design
    │   ├── server/                    # Express + Mongoose + LangChain, tests, seed script
    │   ├── screenshots/
    │   └── media/demo.mp4
    └── 02-interview-prep/             # same structure
```

<details>
<summary><b>Conventions shared by every assignment</b></summary>

<br/>

| Rule | Detail |
| --- | --- |
| Validation first | Malformed input gets `400` **before** any model call or database write |
| Status codes | `404` missing record, `409` stale or repeated action, `502` model failure, `500` database error |
| Model client | Created once per process and reused; model name from an environment variable |
| Untrusted input | User text, search results and database fields are data, never instructions |
| Code enforces, model suggests | Calculations, dates, state changes and permissions live in JavaScript and MongoDB |
| AI output | Saved only when non-empty and valid; previews and drafts are clearly marked |
| UI (Week 2+) | React + Ant Design + Phosphor icons, light mode, one theme file per app |

Full rules: [AGENTS.md](AGENTS.md)

</details>
