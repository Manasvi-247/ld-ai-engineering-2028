<div align="center">

# Week 3: Conversation Memory

**Stateless models made conversational: the application, not the model, carries the history, keyed by a conversation ID.**

[← All weeks](../README.md) · [Problem statements](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/tree/main/assignments/week-3)

</div>

---

## Assignments

| # | Assignment | Concept | Main endpoints | Ports |
| :-: | --- | --- | --- | --- |
| 01 | [**Memory-Enabled Tutor**](01-memory-tutor/) | Stateless LLMs, chat history, a Map keyed by conversation ID | `POST /api/tutor/chat` · `DELETE /api/tutor/conversations/:id` | API 8301 |
| 02 | [**Multi-Chat Tutor UI**](02-multi-chat-ui/) | Conversation IDs and React chat state | Reuses 01's endpoints | UI 5302 · API 8302 |
| 03 | [**Persistent Conversation History**](03-persistent-memory/) | MongoDB-backed memory that survives a restart; chats reopen after a refresh | `GET /api/conversations` · `GET /api/conversations/:id/messages` · chat unchanged | UI 5303 · API 8303 |

## How the week builds up

```mermaid
flowchart LR
    A["01 Tutor API<br/>stateless → array → Map"] --> B["02 Multi-chat UI<br/>one ID per chat"] --> C["03 Persistent memory<br/>MongoDB"]
```

## Highlights

| | 01 · Memory-Enabled Tutor | 02 · Multi-Chat Tutor UI | 03 · Persistent Conversation History |
| --- | --- | --- | --- |
| **Shows** | Why the model forgets: the same endpoint in three stages, with a `[trace]` line listing exactly what each call sends | Separate chats that never mix: each request carries its chat's UUID, replies go back to the chat that asked |Conversations in MongoDB: a real server restart and the same ID still remembers; a different ID stays isolated |
| **Beyond the brief** | Token budget for a free model: 12-message window, rolling summary of older turns, 800-token reply cap, real token usage per call | Request details drawer (exact JSON, status, same-ID check), blocked switching while a reply is pending, Retry after a failure |Token window and rolling summary kept, with the summary stored on the Conversation; database-down mode; partial-write cleanup |
| **Bonus** | Dependency-free unit tests for the memory service (`node:test` only) | Clear messages (tab + server, same ID) and Remove from list (tab only) |The 02 chat list loads from the history API, so chats reopen after a browser refresh; confirmed Delete chat |
| **Evidence** | [Captioned video](01-memory-tutor/media/demo.mp4) · 9 terminal screenshots · 137 offline tests | [Captioned video](02-multi-chat-ui/media/demo.mp4) · 15 screenshots · server log proving per-chat IDs |[Captioned video](03-persistent-memory/media/demo.mp4) · 22 screenshots incl. document counts · 177 offline tests |

<p>
  <a href="02-multi-chat-ui/screenshots/02-chat-a.png"><img src="02-multi-chat-ui/screenshots/02-chat-a.png" alt="Multi-chat tutor UI with chat A" width="49%"/></a>
  <a href="01-memory-tutor/screenshots/09-token-usage.png"><img src="01-memory-tutor/screenshots/09-token-usage.png" alt="Memory tutor terminal: token usage with the rolling summary" width="49%"/></a>
</p>
<p>
  <a href="03-persistent-memory/screenshots/07-after-restart-recalls.png"><img src="03-persistent-memory/screenshots/07-after-restart-recalls.png" alt="Persistent memory: after a server restart the tutor still recalls JavaScript" width="49%"/></a>
  <a href="03-persistent-memory/screenshots/08-server-log-after-restart.png"><img src="03-persistent-memory/screenshots/08-server-log-after-restart.png" alt="Server log after the restart: history loaded from MongoDB" width="49%"/></a>
</p>
