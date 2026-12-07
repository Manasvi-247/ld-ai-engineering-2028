# Week 1 — LLM Applications and AI Agents

Six independent Express backends, progressing from a single SDK call to a multi-tool agent.

| # | Assignment | Primary concept | Endpoint |
| --- | --- | --- | --- |
| 01 | [AI Customer Support Assistant](01-customer-support/) | Gemini SDK | `POST /support/reply` |
| 02 | [AI Interview Feedback System](02-interview-evaluator/) | LangChain | `POST /interview/evaluate` |
| 03 | AI Career Research Assistant | Tavily search agent | `POST /career/analyze` |
| 04 | AI University Helpdesk Agent | Custom tool | `POST /helpdesk/chat` |
| 05 | AI Smart Expense Assistant | Multiple custom tools | `POST /expenses/chat` |
| 06 | AI Shopping Advisor and Market Comparison Agent | Internal + external tools | `POST /shopping/chat` |

Each assignment folder is self-contained: `npm install`, copy `.env.example` to `.env`, then `npm start`.
Every README documents the endpoint contract, validation rules and test results.

Problem statements: [course repo, week 1](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/tree/main/assignments/week-1)
