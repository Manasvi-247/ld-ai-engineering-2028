<div align="center">

# 03 · Persistent Conversation History

**The coding tutor from Assignments 01 and 02, with its memory moved from a Map in RAM to MongoDB. Every successful turn is saved as two Message documents under a Conversation, so a conversation survives a server restart, can be listed and reopened by its ID, and the chat UI from 02 now reopens every chat after a browser refresh.**

![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20%2B%20Mongoose%208-47A248?logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![LangChain](https://img.shields.io/badge/LangChain-ChatGoogle-1C3C3C?logo=langchain&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Tests](https://img.shields.io/badge/offline%20tests-177%20passing-2ea44f)

[Screens](#screens) · [Demo video](#demo-video) · [Try it](#try-it) · [Data model](#data-model) · [A chat turn](#a-chat-turn-read--generate--write) · [Partial writes](#if-a-write-fails-halfway) · [API](#api-reference) · [Live results](#live-results) · [Bonus](#bonus-chats-reopen-after-a-refresh) · [Limits](#limits) · [Tests](#tests) · [Brief](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/blob/main/assignments/week-3/03-persistent-conversation-memory.md)

[← Week 3](../README.md)

</div>

---

## At a glance

| | |
| --- | --- |
| **Problem** | Students lose their conversations whenever the server restarts, because Assignment 01 keeps history in a `Map` in RAM. |
| **Concept** | Replace RAM storage with MongoDB-backed memory: separate Conversation and Message models, async lean reads mapped to `{ role, content }`, an upsert that keeps the original title, awaited writes after a successful reply, and a small history API with no model call. |
| **Server** | [`server/`](server/): Express 5 + Mongoose 8 + LangChain `ChatGoogle`, port **8303**, database `ld-w3-03-persistent-memory`. The chat contract is unchanged from 01. The token budget from 01 (latest 12 messages + rolling summary) is kept, and the summary is now stored on the Conversation document. |
| **Client** | [`client/`](client/): the Slate & Lime chat UI from 02 on port **5303**, now loading its chat list and messages from the API (the brief's bonus). |
| **Status codes** | `400` invalid input · `404` unknown conversation (history routes) · `502` model failure, nothing written · `500` database failure, never a false success |

---

## Screens

| | | |
| :-: | :-: | :-: |
| [<img src="screenshots/02-saved-chat-reopened.png" alt="A saved conversation reopened from the list" width="270"/>](screenshots/02-saved-chat-reopened.png)<br/>**Saved chats:** loaded from MongoDB | [<img src="screenshots/07-after-restart-recalls.png" alt="After a server restart the tutor still recalls JavaScript" width="270"/>](screenshots/07-after-restart-recalls.png)<br/>**After a restart:** still remembers | [<img src="screenshots/10-after-refresh-reopened.png" alt="After a browser refresh the chat reopens" width="270"/>](screenshots/10-after-refresh-reopened.png)<br/>**After a refresh:** chat reopens |
| [<img src="screenshots/11-different-id-isolated.png" alt="A different conversation ID does not know the language" width="270"/>](screenshots/11-different-id-isolated.png)<br/>**Different ID:** isolated | [<img src="screenshots/18-db-down-500.png" alt="Database down: controlled 500 and a warning banner" width="270"/>](screenshots/18-db-down-500.png)<br/>**Database down:** controlled 500 | [<img src="screenshots/20-delete-confirm.png" alt="Delete chat confirmation" width="270"/>](screenshots/20-delete-confirm.png)<br/>**Delete chat:** with confirmation |

## Demo video

▶️ **[Watch the live run (`media/demo.mp4`, 2 min 45 s)](media/demo.mp4)**: the real UI against Gemini and MongoDB Atlas, full screen, with the server log and a shell for document counts and curl checks. A two-line caption names every step: saved chats loading, two turns with counts after each, a **real server restart** and the same ID still remembering, a browser refresh, an isolated second ID, the history routes (list, read, 404, 400), a provider failure, the database-down mode, and Delete chat.

[<img src="screenshots/08-server-log-after-restart.png" alt="Server log after the restart: history 4 messages loaded from MongoDB and sent to the model" width="820"/>](media/demo.mp4)

The log above is the key evidence. After the restart, `[db] … history 4 messages (lean, role/content)` is read from MongoDB, the `[trace]` line shows those four messages sent before the new prompt, and the write logs `existing conversation · messages now 6 · title kept`.

---

## Try it

Requires Node.js 22+, a Gemini API key and a MongoDB Atlas connection string.

```bash
cd week-3/03-persistent-memory/server
npm install
cp .env.example .env          # GEMINI_API_KEY, GEMINI_MODEL, MONGO_URI
npm run seed                  # 2 synthetic conversations (wipes this database's two collections)
npm start                     # http://localhost:8303
npm test                      # 177 offline tests (in-memory MongoDB, fake model, no keys)

cd ../client
npm install
npm run dev                   # http://localhost:5303 (proxies /api to 8303)
```

| Variable (`server/.env`) | Required | Purpose |
| --- | :-: | --- |
| `GEMINI_API_KEY` · `GEMINI_MODEL` | ✅ | Gemini key (never logged) and model name. |
| `MONGO_URI` | ✅ | Connection string ending in the database name, e.g. `/ld-w3-03-persistent-memory`. Never printed. |
| `PORT` | | Default `8303`. |
| `HISTORY_WINDOW_MESSAGES` · `SUMMARY_ENABLED` · `SUMMARY_MIN_BATCH` · `SUMMARY_MAX_OUTPUT_TOKENS` · `MAX_OUTPUT_TOKENS` | | Token budget from [Assignment 01](../01-memory-tutor/#token-budget-beyond-the-brief) (defaults 12, on, 4, 200, 800). `HISTORY_WINDOW_MESSAGES=0 SUMMARY_ENABLED=false` sends the full stored history. |

Other scripts: `npm run db:counts` (documents per collection and per conversation), `npm run start:provider-fail` (every model call fails), `npm run start:db-down` (listens against an unreachable MongoDB to show controlled 500s), and `scripts/demo.sh` (the API cases from the video, with curl).

> [!TIP]
> Atlas refuses connections from an IP that isn't on its Network Access list (a TLS "alert 80" error). If Node reports `querySrv EBADRESP`, the network's DNS can't resolve `mongodb+srv`; use the standard `mongodb://host1,host2,host3/...` string from Atlas instead.

---

## Data model

| Collection | Fields | Notes |
| --- | --- | --- |
| **Conversation** | `_id` (string: the conversation ID the client sends), `title`, `summary`, `summarizedCount`, `createdAt`, `updatedAt` | `title` = first prompt, whitespace collapsed, truncated to 100 characters, written only on insert. `summary` holds the rolling summary from 01 so it also survives restarts. Index `{ updatedAt: -1, _id: 1 }` for the list. |
| **Message** | `_id` (ObjectId), `conversationId` (string), `role` (`user` / `assistant`), `content`, `createdAt`, `updatedAt` | `conversationId` is a reference by value: MongoDB doesn't enforce it. Compound index `{ conversationId: 1, createdAt: 1, _id: 1 }`. |

**Order.** History is read with `sort({ createdAt: 1, _id: 1 })`. The user message of a turn is stamped one millisecond before its reply, and `_id` breaks any remaining tie, so two messages with the same timestamp still come back in a fixed order (tested with deliberately equal timestamps).

---

## A chat turn: read → generate → write

`POST /api/tutor/chat` keeps 01's contract: `{ conversationId, prompt }` → `{ conversationId, response }`.

```mermaid
flowchart LR
    V["validate<br/>id + prompt"] -->|400| X1["no DB read,<br/>no model call"]
    V --> R["read history<br/>Message.find(id)<br/>.sort(createdAt, _id)<br/>.select(role, content).lean()"]
    R -->|500| X2["nothing sent<br/>to the tutor"]
    R --> M["model input<br/>system + summary +<br/>latest 12 + prompt"]
    M --> G["Gemini"]
    G -->|502| X3["nothing written"]
    G --> W1["Conversation.updateOne<br/>$setOnInsert title<br/>$set updatedAt<br/>upsert"]
    W1 --> W2["Message.insertMany<br/>[user, assistant]"]
    W2 -->|500| X4["reply not shown"]
    W2 --> OK["200 response"]
```

1. **Read only this conversation**, asynchronously, as lean objects projected to `role` and `content` and mapped to `{ role, content }` before the model call.
2. **Generate.** Model input order is unchanged from 01: system prompt, rolling summary (when older turns have left the window), the latest 12 stored messages, then the current prompt once.
3. **Write only after a successful, non-empty reply**, and await both writes before answering:
   - `Conversation.updateOne({ _id }, { $setOnInsert: { title, … }, $set: { updatedAt } }, { upsert: true })`: creates the metadata on the first turn, keeps the original title on every later turn, and moves `updatedAt` so the list order follows activity.
   - `Message.insertMany([user, assistant], { ordered: true })`.
4. Only then return `200`. A provider failure returns `502` before any write; a database failure returns `500`. The two are separate code paths and separate log lines.

## If a write fails halfway

The two writes are **not atomic** (no transaction), and the code doesn't pretend otherwise:

| What fails | What is left in MongoDB | What the client gets |
| --- | --- | --- |
| The upsert | Nothing | `500`, reply not shown |
| The message insert, new conversation | This turn's messages are deleted by their ids; the just-created conversation is deleted again if it has no messages (best effort) | `500`, reply not shown |
| The message insert, existing conversation | `updatedAt` has moved, no new messages | `500`; the next turn works normally and the failed prompt is not sent twice |
| The cleanup itself | A conversation with no messages (`GET …/messages` returns `[]`) | `500`; logged with the outcome |
| Only the rolling-summary save (the turn is already saved) | The turn; the old summary | `200` (the reply is saved and reloads fine); logged, and the next turn summarises again |

A MongoDB transaction would make the turn atomic, but it needs a replica set and adds latency; for a tutor chat, "no false success, no orphaned messages" is the guarantee this app makes.

---

## API reference

| Method & path | Response | Errors | Model call |
| --- | --- | --- | :-: |
| `POST /api/tutor/chat` `{ conversationId, prompt }` | `200 { conversationId, response }` | `400` · `502` "The tutor couldn't reply. Nothing was saved." · `500` "The conversation couldn't be loaded. Nothing was sent to the tutor." / "The reply couldn't be saved, so it wasn't shown." | ✅ |
| `GET /api/conversations` | `200 [{ id, title, updatedAt }]`, most recently updated first | `500` | — |
| `GET /api/conversations/:id/messages` | `200 { conversationId, messages: [{ role, content }] }`, oldest first | `400` invalid id · `404` "Conversation not found." · `500` | — |
| `DELETE /api/tutor/conversations/:id` | `204` (also for an unknown id) | `400` · `500` | — |
| `GET /api/tutor/health` | `200 { status, db: "up", historyWindowMessages, summaryEnabled, summaryMinBatch }` | `503` with `db: "down"` | — |

Error bodies are `{ "error": "…" }`; stack traces, driver messages and the connection string never reach the client, and logs show only the error's class name.

---

## Live results

Recorded live against Gemini and MongoDB Atlas (`media/demo.mp4`). The database was seeded with two synthetic conversations first.

| # | Acceptance test | What we did | Expected | Result | |
| :-: | --- | --- | --- | --- | :-: |
| 1 | Fresh ID, successful first turn | New chat → "I'm a beginner and I'm learning JavaScript." | One conversation and two messages | ✅ `[db] … new conversation "I'm a beginner and I'm learning JavaScr…" · messages now 2`; counts: that conversation has 2 messages | [📷](screenshots/04-counts-first-turn.png) |
| 2 | Second turn with same ID | "Show me one tiny closure example." | Same metadata, four messages | ✅ Trace sends the 2 stored messages first; `existing conversation · messages now 4 · title kept`; counts show 4 | [📷](screenshots/06-counts-second-turn.png) |
| 3 | Restart backend and reuse ID | Server stopped and started again, then "Which language am I learning?" | Stored history informs the response | ✅ `history 4 messages (lean, role/content)` after the restart; "You are learning JavaScript! We talked about it in our very first message." | [📷](screenshots/07-after-restart-recalls.png) · [log](screenshots/08-server-log-after-restart.png) |
| 4 | Send different ID | New chat → "Which language am I learning?" | No messages from the first conversation in context | ✅ History 0 messages; "You haven't told me which programming language you are learning yet!" | [📷](screenshots/11-different-id-isolated.png) |
| 5 | List conversations | `scripts/demo.sh 5` | Correct titles, latest activity first | ✅ Titles are the first prompts; the newest chat first, then the seeded ones | [📷](screenshots/12-list-conversations.png) |
| 6 | Read existing / unknown | `GET …/<id>/messages`; `scripts/demo.sh 7`, `8` | Ordered messages / HTTP 404 | ✅ 6 messages, user and assistant alternating oldest first; unknown id `404`; malformed id `400` before any database read | [📷](screenshots/13-read-messages.png) · [📷](screenshots/14-unknown-404-invalid-400.png) |
| 7 | Provider failure | `npm run start:provider-fail`, send in the saved chat | No new successful turn written | ✅ UI error with Retry, no tutor bubble; `502 model failed · history unchanged (6 messages)`; counts unchanged | [📷](screenshots/15-provider-502.png) · [📷](screenshots/16-counts-unchanged-after-502.png) |
| 8 | Database unavailable | `npm run start:db-down` | Controlled HTTP 500; no false success | ✅ Health 503; list and chat return `500` ("Nothing was sent to the tutor"); no model call; UI shows a database warning banner | [📷](screenshots/18-db-down-500.png) · [📷](screenshots/19-db-down-terminal.png) |
| B1 | Bonus: refresh | Reload the browser | Chats reopen after refresh | ✅ All saved chats listed; opening one reloads its messages from the API | [📷](screenshots/10-after-refresh-reopened.png) |
| B2 | Delete chat | ⋯ → Delete chat → confirm, then reload | Conversation and messages removed | ✅ `204 deleted conversation + 2 messages · other conversations untouched`; still gone after reload; final counts 3 conversations, 12 messages | [📷](screenshots/22-final-counts.png) |

More screens: [saved list on load](screenshots/01-saved-list.png) · [first turn saved](screenshots/03-first-turn-saved.png) · [second turn](screenshots/05-second-turn.png) · [list after refresh](screenshots/09-after-refresh-list.png) · [database-down UI](screenshots/17-db-down-ui.png) · [after delete](screenshots/21-after-delete-refresh.png).

---

## Bonus: chats reopen after a refresh

The brief's bonus: *"Connect the history GET routes to Assignment 02's React chat list so chats reopen after browser refresh."*

- On load the sidebar fills from `GET /api/conversations` (grouped Today / Yesterday / Earlier by `updatedAt`). Opening a chat lazily loads `GET /api/conversations/:id/messages` once and caches it; the composer stays locked until the messages are on screen.
- A new chat still gets its ID from `crypto.randomUUID()` in the New chat handler. It is marked **Not saved yet** until its first successful reply, then **Saved in MongoDB**; a chat with no saved reply disappears on refresh, and the tooltip says so.
- 02's "This tab only" notice is replaced by "Chats are saved. Refresh or restart the server and reopen any chat from the list."
- 02's "Clear messages" and "Remove from list" become one **Delete chat** with a confirmation: a tab-only removal would come back after a refresh. The chat leaves the list only after the `204`.
- When health reports the database down, a warning banner explains that saved chats can't load and new replies can't be saved; failures are shown as errors, never as tutor replies.

**UI state vs MongoDB vs model input.** The tab holds what is on screen (including failed attempts); MongoDB holds only successful user/assistant pairs plus the rolling summary; the model receives the system prompt, the summary and the latest 12 stored messages. The Request details drawer shows all three.

---

## Limits

- **IDs are not ownership.** A conversation ID partitions history; it is not authentication. Anyone who can reach the API and knows an ID can read, continue or delete that conversation, and the list shows every conversation in the database. A real app needs accounts and a user ID on every document.
- **Concurrent turns on one conversation** read the same history snapshot and can interleave; the UI prevents this by blocking sends while a reply is pending.
- **Unbounded history.** Storage keeps every message and the list has no paging. The token window and summary bound what the model receives, not what is stored.
- **Not atomic.** See [If a write fails halfway](#if-a-write-fails-halfway).
- **Dependency advisory.** `npm audit` reports advisories in the MongoDB driver bundled with Mongoose 8; the suggested fix is a breaking upgrade to Mongoose 9, left for a separate change.

## Tests

```bash
cd server && npm test    # 177 tests, offline: in-memory MongoDB + a fake model
```

`test/acceptance.test.js` has one test per row of the brief's table, including a restart (disconnect, reconnect, new app instance) and a real database disconnect. Other files cover the store (title kept by `$setOnInsert`, `updatedAt` moving, the lean projection, equal-timestamp ordering by `_id`, the compound index used by the query plan, the summary surviving a restart, partial-write cleanup), database failures on every route, delete, the history routes, and the token window, summary, trace and token logs carried over from 01.

## Requirements checklist

- [x] RAM storage replaced with separate Mongoose Conversation and Message models
- [x] Only the matching history fetched, asynchronously, as lean objects mapped to role and content before the model call
- [x] Chronological order with `_id` as a deterministic tie-breaker
- [x] Upsert creates metadata on the first successful turn and keeps the original title
- [x] The successful user/assistant pair stored after generation; writes awaited before success
- [x] `400` / `404` / `502` / `500` returned appropriately
- [x] List and message retrieval as normal Express endpoints with no model call; synthetic data; IDs documented as not establishing ownership
- [x] All eight acceptance tests recorded live, including a real restart, with screenshots and a captioned video
- [x] **Bonus:** the 02 chat list reopens chats after a browser refresh
