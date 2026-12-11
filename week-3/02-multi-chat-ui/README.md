<div align="center">

# 02 · Multi-Chat Tutor UI

**A React chat interface with New chat and switching between chats while the page is open. Every chat has its own conversation ID, every request carries the ID of the chat it came from, and the Map-backed tutor from Assignment 01 keeps a separate history per ID, so topics never mix.**

![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?logo=react&logoColor=black)
![Ant Design](https://img.shields.io/badge/Ant%20Design-6-0170FE?logo=antdesign&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-ChatGoogle-1C3C3C?logo=langchain&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Tests](https://img.shields.io/badge/server%20tests-137%20passing-2ea44f)

[Screens](#screens) · [Demo video](#demo-video) · [Try it](#try-it) · [How it works](#how-it-works) · [Three kinds of state](#ui-state-vs-server-ram-vs-model-input) · [Live results](#live-results) · [Bonus](#bonus-clear-and-remove) · [Checklist](#requirements-checklist) · [Brief](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/blob/main/assignments/week-3/02-multi-chat-frontend.md)

[← Week 3](../README.md)

</div>

---

## At a glance

| | |
| --- | --- |
| **Problem** | A student wants separate chats for interview prep, React and JavaScript without the tutor mixing topics. |
| **Concept** | Conversation IDs and React chat state: the browser owns the list of chats; the server owns each conversation's memory, keyed by the ID the browser sends. |
| **Backend** | [`server/`](server/) is a copy of [Week 3 · 01](../01-memory-tutor/) in Map mode on port **8302**: `POST /api/tutor/chat` and `DELETE /api/tutor/conversations/:id`, with the same token budget (latest 12 messages + rolling summary). A copy, not an import, because every assignment is self-contained. |
| **Frontend** | [`client/`](client/): React + Vite on port **5302** (proxy `/api` → 8302), Ant Design + Phosphor icons, Slate & Lime theme in [`client/src/theme.js`](client/src/theme.js). No MongoDB and no browser storage, as the brief asks. |
| **Bonus** | Clear messages (this tab **and** the server's memory for that ID) and Remove from list (this tab only), each with a confirmation that says exactly what it does. |

## Screens

| | | |
| :-: | :-: | :-: |
| [<img src="screenshots/02-chat-a.png" alt="Chat A with two messages and a closure example" width="270"/>](screenshots/02-chat-a.png)<br/>**Chat A:** two messages, one ID | [<img src="screenshots/03-same-id-both-requests.png" alt="Request details drawer showing both requests with the same conversation ID" width="270"/>](screenshots/03-same-id-both-requests.png)<br/>**Request details:** same UUID twice | [<img src="screenshots/05-new-chat-b.png" alt="New chat B with a new ID and an empty transcript" width="270"/>](screenshots/05-new-chat-b.png)<br/>**New chat B:** new ID, blank |
| [<img src="screenshots/06-switch-blocked-while-pending.png" alt="Switching chats is blocked while a reply is pending" width="270"/>](screenshots/06-switch-blocked-while-pending.png)<br/>**Pending:** switching is blocked | [<img src="screenshots/07-chat-b-no-a-history.png" alt="Chat B does not know chat A's language" width="270"/>](screenshots/07-chat-b-no-a-history.png)<br/>**Isolation:** B can't see A | [<img src="screenshots/08-chat-a-restored-follow-up.png" alt="Chat A restored with a follow-up" width="270"/>](screenshots/08-chat-a-restored-follow-up.png)<br/>**Back to A:** restored, same ID |
| [<img src="screenshots/13-backend-502.png" alt="Backend 502 shown as an error with Retry" width="270"/>](screenshots/13-backend-502.png)<br/>**502:** error, no fake reply | [<img src="screenshots/09-clear-confirm.png" alt="Clear messages confirmation" width="270"/>](screenshots/09-clear-confirm.png)<br/>**Bonus:** clear with confirmation | [<img src="screenshots/15-after-refresh.png" alt="After refresh only a fresh chat remains" width="270"/>](screenshots/15-after-refresh.png)<br/>**Refresh:** list is gone |

## Demo video

▶️ **[Watch the live run (`media/demo.mp4`, 1 min 42 s)](media/demo.mp4)**: the real UI against the real Gemini model, driven step by step with a visible cursor, with a caption naming each acceptance test. It covers both chats, the same-ID check in Request details, the blocked switch while a reply is pending, switching back, the clear and remove bonus, the server log, a backend 502 with Retry, and a page refresh.

[<img src="screenshots/12-server-log.png" alt="Server log: chat A's requests share one conversation ID, chat B's is separate" width="820"/>](media/demo.mp4)

The server log above is the proof of what reached the model. Both of chat A's first requests and its follow-up show `conv=b15dbc4e-…`, with history growing 2 → 4 → 6 messages. Chat B's request shows `conv=22671bcf-…` and only `[system] tutor prompt | [user*]`, so none of A's history was sent. Clearing B logs `cleared 2 messages · other conversations untouched`.

---

## Try it

Requires Node.js 22+ and a Gemini API key.

```bash
# 1. API (Assignment 01's tutor, Map mode, port 8302)
cd week-3/02-multi-chat-ui/server
npm install
cp .env.example .env          # add GEMINI_API_KEY and GEMINI_MODEL
npm start                     # http://localhost:8302 · npm test runs 137 offline tests

# 2. UI (port 5302, /api is proxied to 8302)
cd ../client
npm install
npm run dev                   # open http://localhost:5302
```

| Variable (`server/.env`) | Required | Purpose |
| --- | :-: | --- |
| `GEMINI_API_KEY` | ✅ | Your Gemini key. Never logged. |
| `GEMINI_MODEL` | ✅ | Model name, e.g. a Flash model available to your key. |
| `PORT` | | Defaults to `8302`. The client's proxy expects 8302. |
| `MEMORY_MODE` | | `map` (default). The UI needs Map mode for per-chat memory. |
| `HISTORY_WINDOW_MESSAGES`, `SUMMARY_ENABLED`, `SUMMARY_MIN_BATCH`, `SUMMARY_MAX_OUTPUT_TOKENS`, `MAX_OUTPUT_TOKENS` | | Token budget, same as [Assignment 01](../01-memory-tutor/#token-budget-beyond-the-brief). |

To see a 502 in the UI: stop the server and start it with `npm run start:provider-fail` (every model call fails, nothing is saved), send a message, then restart with `npm start` and press **Retry**.

---

## How it works

```mermaid
sequenceDiagram
    participant UI as React (ChatPage)
    participant API as Express :8302
    participant Map as Map<conversationId, history>
    participant M as Gemini
    UI->>UI: chatId = active.id (captured before the request)
    UI->>API: POST /api/tutor/chat { conversationId: chatId, prompt }
    API->>Map: get(chatId)
    API->>M: system prompt + this chat's history + prompt
    M-->>API: reply
    API->>Map: append user + assistant pair (only on success)
    API-->>UI: { conversationId, response }
    UI->>UI: append reply to chats[chatId], whichever chat is open
```

| Brief requirement | Where it lives |
| --- | --- |
| `crypto.randomUUID()` in a lazy initializer or the New chat handler, never per request | [`state/chats.js`](client/src/state/chats.js) `createChat()`, called only by `initialState()` (passed lazily to `useReducer`) and by the New chat handler `startChat()` |
| Active ID + a collection of chat records (id, title, messages) | Reducer state `{ chats: { [id]: chat }, activeId, pending }`; the visible transcript is derived from `chats[activeId]` |
| New chat = own ID + empty message list; switching restores the transcript | `new_chat` and `select` actions; switching only changes `activeId` |
| Send the selected ID; show replies only in the originating chat | `send()` captures `chatId` before awaiting; `send_success` / `send_failure` write to `chats[chatId]`. The API helper also rejects a reply whose `conversationId` differs from the one sent |
| Disable sending and switching while pending | `pending` disables the composer, New chat, chat menus and every other chat row (tooltip: *Wait for the reply to finish*) |
| Empty input, loading, failed requests | Blank input shows a hint and sends nothing; a "Thinking… replies go to this chat" bubble while loading; a failed request shows a red notice with the HTTP status and **Retry**, never an assistant bubble |
| Map-backed backend, no MongoDB or browser persistence | Server in Map mode; no `localStorage`; a banner and the **This tab only** tag say so |

**First-message titles.** A chat is titled from its first message (trimmed, shortened), not by a model call.

**Request details drawer.** For the open chat: the full conversation ID, the last request's exact JSON body, status and timing, a banner confirming that every request from this chat sent the same ID, earlier requests, and a short "Where this conversation lives" explainer. It's how you compare transmitted IDs without opening DevTools.

### Files

```
client/src/
├── main.jsx · App.jsx            # ConfigProvider with theme.js
├── theme.js                      # the only place colours are defined (Slate & Lime)
├── state/chats.js                # createChat (randomUUID), reducer, first-message titles
├── pages/ChatPage.jsx            # active chat, send / retry with the captured chat ID, clear / remove
├── services/api.js               # POST /tutor/chat, DELETE /tutor/conversations/:id, request traces
└── components/                   # ChatSidebar, ChatHeader, Transcript, Message, Composer,
                                  # RequestDetailsDrawer, Markdown + CodeBlock, EmptyStates
server/                           # Assignment 01's tutor (Map mode, port 8302) + its 137 tests
```

---

## UI state vs server RAM vs model input

The brief asks to explain the difference. One conversation exists in three places:

| Layer | What it holds | Lifetime | Who controls it |
| --- | --- | --- | --- |
| **UI state** (React reducer) | The chat list, titles, every message shown, failed attempts and request traces | Until this tab is refreshed or closed | The browser |
| **Server RAM** (`Map<conversationId, messages[]>`) | Only successful user/assistant pairs for each ID, plus a rolling summary once a chat grows | Until the server restarts | The Express server |
| **Model input** (one call) | System prompt, that ID's latest 12 stored messages (older turns as a short summary), the current prompt once | One request | Rebuilt by the server on every call |

They can differ, and the UI is honest about it:

- A **failed** message stays visible in the UI but was never stored on the server, so its notice says *This message is not part of the tutor's memory*.
- After a **server restart**, the UI still shows the transcript, but the server's Map is empty, so the tutor no longer remembers it. In the demo the 502 step restarts the server, so the retried question is self-contained.
- After a **page refresh**, the server may still hold the histories, but the browser has lost the IDs, so nobody can reach them. Assignment 03 adds MongoDB so chats can be reopened.
- **Remove from list** forgets the ID in this tab only; **Clear messages** also deletes the server's history for that ID.

An ID partitions history; it is not authentication. Anyone who knows an ID could continue that conversation (see [Assignment 01 · Limits](../01-memory-tutor/#limits-explained)).

---

## Live results

Recorded live against Gemini (`media/demo.mp4`); replies are model-written, so wording varies between runs.

| # | Acceptance test | What we did | Expected | Result | |
| :-: | --- | --- | --- | --- | :-: |
| 1 | New chat A, send two messages | "I'm a beginner and my preferred language is JavaScript." then "Show me a tiny closure example." | Same UUID in both requests | ✅ Request details: “All 2 message requests from this chat sent the same conversation ID” (`b15dbc4e-…`); server log shows the same `conv=` for both, history 2 → 4 | [📷](screenshots/03-same-id-both-requests.png) |
| 2 | New chat B | Click **New chat** | New ID and a blank transcript | ✅ `22671bcf-…`, 0 messages, starter questions shown | [📷](screenshots/05-new-chat-b.png) |
| 3 | Ask in B about A | "Which language did I say I prefer?" | No A history supplied | ✅ "You haven't told me your preferred language yet!"; server trace for B: 2 messages, nothing from A | [📷](screenshots/07-chat-b-no-a-history.png) |
| 4 | Switch back to A | Click chat A, then "Make that example even simpler." | A transcript restored; follow-up uses A's ID | ✅ Transcript restored; follow-up logged with A's `conv=`, history 6 messages, simpler `createCounter` example | [📷](screenshots/08-chat-a-restored-follow-up.png) |
| 5 | Switch during loading | Network slowed in Chrome to make the wait visible, then click chat A while B is pending | Blocked, or the reply safely goes to the originating chat | ✅ Blocked: A's row is disabled with *Wait for the reply to finish*; the reply landed in B | [📷](screenshots/06-switch-blocked-while-pending.png) |
| 6 | Backend returns 502 | Server restarted with `npm run start:provider-fail`, then a message | Error visible; no invented assistant reply | ✅ Red notice "The tutor couldn't reply. Nothing was saved." with `HTTP 502` and **Retry**; header shows "1 not sent"; no tutor bubble | [📷](screenshots/13-backend-502.png) |
| 6b | Retry after recovery | Server restarted with `npm start`, then **Retry** | Same message re-sent with the same ID | ✅ Reply shown in chat A; the failed notice is replaced | [📷](screenshots/14-retry-succeeds.png) |
| 7 | Refresh page | Reload | Chat list disappears; no persistence claimed | ✅ Only a fresh empty chat with a new ID; the banner says history isn't saved | [📷](screenshots/15-after-refresh.png) |
| 8 | Empty input | Send blank or whitespace-only text | No request; a hint | ✅ Hint under the composer, no request sent (checked against a request-logging mock; the server would also answer 400) | – |
| B1 | Bonus: clear B | Chat B menu → **Clear messages** → confirm | Tab transcript and server memory cleared, ID kept | ✅ `DELETE … 204`; server logs `cleared 2 messages · other conversations untouched` | [📷](screenshots/10-chat-b-cleared.png) |
| B2 | Bonus: remove B | Chat B menu → **Remove from list** → confirm | Gone from this tab only | ✅ Only chat A remains | [📷](screenshots/11-chat-b-removed.png) |

More screens: [request details, scrolled](screenshots/04-where-it-lives.png) · [first chat](screenshots/01-first-chat.png) · [clear confirmation](screenshots/09-clear-confirm.png) · [server log](screenshots/12-server-log.png).

---

## Bonus: clear and remove

The brief's bonus: *"Add a local-only delete/clear chat action. If you delete server history too, use the selected conversation ID and explain the difference."* Both are in each chat's ⋯ menu, disabled while a reply is pending:

| Action | This tab | Server | Conversation ID |
| --- | --- | --- | --- |
| **Clear messages** | Transcript emptied | `DELETE /api/tutor/conversations/:id` for the selected ID clears its history and summary | Kept: the next message starts fresh under the same ID |
| **Remove from list** | Chat removed | Untouched: the history stays in RAM until a restart, unreachable from this tab | Forgotten by the tab |

Clear only empties the tab after the server answers `204`. If the DELETE fails, nothing is cleared and an error says so, so the tab and the server never disagree silently.

## UI notes

- **Slate & Lime**, light only: a slate sidebar, a lime primary action (New chat, Send), lime-tinted user bubbles and white tutor cards. `npm run check:contrast` checks every text/tag pair against WCAG AA, and all of them pass.
- Tutor replies render Markdown with fenced code blocks (language label + Copy); the user's own text is shown as plain text.
- Keyboard: Enter sends, Shift+Enter adds a new line, arrow keys move through the chat list; the active chat is marked with `aria-current`, and a polite live region announces replies and failures.
- At narrow widths the chat list becomes a drawer; at desktop widths it can be hidden.

---

## Requirements checklist

- [x] `crypto.randomUUID()` only in the lazy initializer and the New chat handler
- [x] Active ID + keyed chat records (id, title, messages) with a visible chat list
- [x] Each new chat gets its own ID and an empty transcript; switching restores it
- [x] Every call sends the selected ID; replies go only to the originating chat (captured ID, plus an ID check on the response)
- [x] Sending and switching disabled while a reply is pending
- [x] Empty input, loading and failure states; a failed request is never shown as a tutor reply
- [x] Map-backed backend (Assignment 01); no MongoDB, no browser persistence
- [x] All seven acceptance tests recorded live, with screenshots and a captioned video
- [x] **Bonus:** clear (tab + server, same ID) and remove (tab only), with the difference explained
- [x] UI state vs server RAM vs model input explained
