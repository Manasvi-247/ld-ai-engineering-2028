<div align="center">

# 01 · Memory-Enabled Coding Tutor

**A beginner-friendly coding tutor API that remembers each conversation. The same endpoint is built in three stages (stateless, one shared array, a Map keyed by conversation ID) so the terminal shows exactly why the application, not the model, has to carry the history.**

![LangChain](https://img.shields.io/badge/LangChain-ChatGoogle-1C3C3C?logo=langchain&logoColor=white)
![Memory](https://img.shields.io/badge/memory-stateless%20→%20array%20→%20Map-8250df)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Tests](https://img.shields.io/badge/offline%20tests-137%20passing-2ea44f)

[Demo video](#demo-video) · [Try it](#try-it) · [Three stages](#the-three-stages) · [What the model sees](#what-the-model-sees) · [Token budget](#token-budget-beyond-the-brief) · [API](#api-reference) · [Limits](#limits-explained) · [Live results](#live-results) · [Bonus](#bonus-dependency-free-unit-tests) · [Tests](#tests) · [Brief](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/blob/main/assignments/week-3/01-memory-enabled-tutor.md)

[← Week 3](../README.md)

</div>

---

## At a glance

| | |
| --- | --- |
| **Problem** | A coding tutor that answers isolated questions can't handle follow-ups such as "simplify the previous example". The model remembers nothing between calls; the application has to send the earlier turns with every request. |
| **Concept** | Stateless vs stateful application: conversation history kept in a JavaScript array, then in a `Map` keyed by conversation ID, assembled into LangChain messages (`SystemMessage`, `HumanMessage`, `AIMessage`) for Gemini (`ChatGoogle`) |
| **Endpoints** | `POST /api/tutor/chat` · `DELETE /api/tutor/conversations/:id` |
| **Input** | `{ "conversationId": "chat-1", "prompt": "<the learner's question>" }` |
| **Output** | `{ "conversationId": "chat-1", "response": "<tutor reply, Markdown with fenced code>" }` |
| **Stage** | `MEMORY_MODE=stateless \| array \| map` (default `map`), printed at startup |
| **Token budget** | *Beyond the brief.* Only the latest **12** stored messages are sent word for word, older turns are folded into a short **rolling summary**, replies are capped at **800** output tokens, and every call logs its real token usage. These are our own defaults for a free, rate-limited Gemini model, not part of the brief, whose baseline is "send the full history every turn". Reproduce the baseline with `HISTORY_WINDOW_MESSAGES=0 SUMMARY_ENABLED=false npm start`. See [Token budget](#token-budget-beyond-the-brief). |

**The model is stateless; the server is not.** Every call sends the tutor's system prompt, then *this conversation's* earlier user and assistant messages in order, then the current prompt exactly once. The current prompt is stored only after Gemini returns a non-empty reply, together with that reply, so a failed call leaves the history exactly as it was.

```text
POST { conversationId, prompt } ──► validate ──► history = memory.get(id)      (a copy)
                                                     │
            [SystemMessage, ...history, HumanMessage(prompt)] ──► Gemini ──► reply
                                                                               │
                  non-empty reply? ── yes ──► memory.append(id, [user, assistant]) ──► 200
                                   └─ no / error ──► nothing stored ──► 502
```

> [!NOTE]
> Replies are written by the model, so wording differs between runs. Check behaviour (what is recalled, what is not), not exact phrasing. The `[trace]` line in the server terminal is the evidence of what the model was given.

---

## Demo video

▶️ **[Watch the live test run (`media/demo.mp4`, 2 min)](media/demo.mp4)**: every case sent one by one against the real Gemini model, with a caption saying what is being tested. Left: the server's live trace (the exact message list sent to Gemini for each request, then the reply size, model time, history size and token usage). Right: `scripts/demo.sh` sending each request and printing the response. Covers the stage comparison (stateless → array → Map), the shared-array leak, isolation, clear, validation, the token budget with the rolling summary, a model failure and a restart.

[<img src="screenshots/03-map-isolation.png" alt="Live trace and responses for chat A and chat B recalling their own preferred language" width="820"/>](media/demo.mp4)

### Screens

| | | |
| :-: | :-: | :-: |
| [<img src="screenshots/01-stage-stateless.png" alt="Stateless stage: the follow-up has no history" width="270"/>](screenshots/01-stage-stateless.png)<br/>**Stateless:** turn 2 sees 2 messages | [<img src="screenshots/02-array-leak.png" alt="Shared array: chat B reads chat A's message" width="270"/>](screenshots/02-array-leak.png)<br/>**Shared array:** B reads A (leak) | [<img src="screenshots/03-map-isolation.png" alt="Map: chat A recalls JavaScript, chat B recalls Python" width="270"/>](screenshots/03-map-isolation.png)<br/>**Map:** A → JavaScript, B → Python |
| [<img src="screenshots/04-simplify-previous.png" alt="Simplify the previous example" width="270"/>](screenshots/04-simplify-previous.png)<br/>**Follow-up:** simplify the previous example | [<img src="screenshots/05-clear-a.png" alt="Clear chat A, chat B untouched" width="270"/>](screenshots/05-clear-a.png)<br/>**Clear A:** `204`, B still Python | [<img src="screenshots/06-validation.png" alt="Validation errors" width="270"/>](screenshots/06-validation.png)<br/>**Validation:** `400`, no model call |
| [<img src="screenshots/09-token-usage.png" alt="Token usage with the rolling summary" width="270"/>](screenshots/09-token-usage.png)<br/>**Token budget:** summary recalls turn 1 | [<img src="screenshots/07-provider-failure.png" alt="Model failure returns 502" width="270"/>](screenshots/07-provider-failure.png)<br/>**Model failure:** `502`, nothing saved | [<img src="screenshots/08-restart.png" alt="After a restart the memory is empty" width="270"/>](screenshots/08-restart.png)<br/>**Restart:** RAM memory gone |

---

## Try it

```bash
cd week-3/01-memory-tutor
npm install
cp .env.example .env          # set GEMINI_API_KEY and GEMINI_MODEL
npm start                     # → listening on http://localhost:8301, MEMORY_MODE=map
```

In a second terminal:

```bash
scripts/demo.sh               # acceptance cases 1–11 (server in map mode)
scripts/demo.sh 6             # one case (here: simplify the previous example)
npm test                      # 137 offline tests, no API key or network needed
```

Run another stage (environment variables set on the command line win over `.env`):

```bash
MEMORY_MODE=stateless npm start    # then: scripts/demo.sh stage stateless
MEMORY_MODE=array npm start        # then: scripts/demo.sh stage array   and   scripts/demo.sh leak
npm run start:provider-fail        # every model call fails; then: scripts/demo.sh 12
HISTORY_WINDOW_MESSAGES=4 SUMMARY_MIN_BATCH=2 npm start   # then: scripts/demo.sh tokens
HISTORY_WINDOW_MESSAGES=0 SUMMARY_ENABLED=false npm start   # the brief's baseline: the full history every turn
```

Or ask your own question:

```bash
curl -s -X POST http://localhost:8301/api/tutor/chat \
  -H 'Content-Type: application/json' \
  -d '{"conversationId":"chat-1","prompt":"I am a beginner learning closures. Explain with a small example."}' | jq
```

<details>
<summary><b>Environment variables</b></summary>

<br/>

| Variable | Required | Description |
| --- | :-: | --- |
| `GEMINI_API_KEY` | ✔ | Gemini API key. Never logged. |
| `GEMINI_MODEL` | ✔ | Gemini model name. |
| `PORT` | | Server port, defaults to `8301`. |
| `MEMORY_MODE` | | `stateless`, `array` or `map`, defaults to `map`. |
| `MODEL_TIMEOUT_MS` | | Per-call timeout for Gemini, defaults to `30000` (30 s). |
| `HISTORY_WINDOW_MESSAGES` | | Latest stored messages sent to the model, defaults to `12` (6 turns). Even numbers only (whole pairs); `0` sends the whole history. Our own default, beyond the brief. |
| `MAX_OUTPUT_TOKENS` | | Cap on each tutor reply, defaults to `800`. Our own default, beyond the brief. |
| `SUMMARY_ENABLED` | | Rolling summary of turns that leave the window, defaults to `true`. `false` = window only. Beyond the brief. |
| `SUMMARY_MIN_BATCH` | | Summarise once this many messages (even) have left the window, defaults to `4`. |
| `SUMMARY_MAX_OUTPUT_TOKENS` | | Output cap for the summariser call, defaults to `200`. |

The server checks these at startup and exits with a message naming the variable (never its value) if one is missing or invalid.

</details>

<details>
<summary><b>Live terminal trace</b></summary>

<br/>

For every chat request the server prints the **model input** before the call and the outcome after it. Messages are shown as short one-line previews (50 characters); the system prompt is named, not printed; `[user*]` marks the current prompt.

```text
[api] memory tutor listening on http://localhost:8301 · model <model>
[api] MEMORY_MODE=map: Map keyed by conversationId; each conversation has its own history, kept in RAM until restart
[api] token budget: latest 12 messages sent · replies capped at 800 output tokens
[trace] map conv=chat-a → 4 messages: [system] tutor prompt | [user] "I am a beginner. My preferred language is JavaS…" | [assistant] "Great choice! JavaScript is a fantastic first la…" | [user*] "Which language do I prefer?"
[tutor] conv=chat-a → reply 412 chars · model 1.8s · history now 4 messages
[tokens] conv=chat-a → in 312 · out 98 · cached 0 · total 410 · window 2/2 msgs
```

| Line | Meaning |
| --- | --- |
| `[trace] stateless conv=chat-a → 2 messages: [system] tutor prompt \| [user*] "…"` | stage 1: no history is ever sent |
| `[trace] array conv=chat-b → 4 messages: … [user] "My name is Misha…"` | stage 2: chat B's input contains chat A's message (the leak) |
| `[tutor] … · nothing stored (stateless)` / `· shared history now 6 messages` | what was stored after the reply, per stage |
| `… 4 earlier messages not sent (window 12) \| …` | the history window left the 4 oldest stored messages out of this call (they are still stored) |
| `… 6 more sent, not previewed \| …` | long inputs: only the latest 6 sent messages are previewed, the rest are counted |
| `[tokens] conv=chat-a → in 812 · out 156 · cached 0 · total 968 · window 12/18 msgs` | real usage from Gemini for the tutor call; window = earlier messages sent / stored |
| `[tokens] conv=chat-a → usage not reported` | the provider sent no usage metadata (never estimated) |
| `[tokens] … · reply truncated at cap` | the reply hit `MAX_OUTPUT_TOKENS`; it is still returned and stored |
| `[tutor] conv=chat-a → 502 model failed (Error) · 0.8s · history unchanged (2 messages)` | provider error: nothing stored |
| `[tutor] conv=chat-a → 502 empty reply · model 1.1s · history unchanged (2 messages)` | empty model output: nothing stored |
| `[tutor] conv=chat-a → 502 model timed out · 30.0s · history unchanged (2 messages)` | per-call timeout |
| `[tutor] chat → 400 prompt must not be empty or whitespace only. (no model call)` | validation |
| `[memory] conv=chat-a → 204 cleared 4 messages · other conversations untouched` | map: one conversation cleared |
| `[memory] conv=chat-a → 204 cleared the SHARED array: 6 messages from every conversation` | array: clearing "A" wipes everyone |
| `[memory] conv=chat-a → 204 no-op: stateless mode stores nothing` | stateless |

Error text from the provider is never logged or returned (it could contain request details); only the error's class name is.

</details>

---

## The three stages

The brief asks for three milestones. All three are kept, as separate modules behind **one interface** (`get`, `append`, `count`, `clear`), and the controller does not know which one it is using. `MEMORY_MODE` picks one at startup.

| Stage | Module | Storage | What a follow-up sees |
| --- | --- | --- | --- |
| 1 · stateless | `src/memory/statelessMemory.js` | nothing | Only the system prompt and the current prompt. "Which language do I prefer?" has nothing to refer to. |
| 2 · array | `src/memory/arrayMemory.js` | **one module-level array** for the whole process | Every earlier message from **every** conversation. Follow-ups work, but chat B reads chat A. **Unsafe on purpose.** |
| 3 · map | `src/memory/historyService.js` | `Map<conversationId, message[]>` inside a history service | Only this conversation's earlier messages, in order. |

```mermaid
flowchart LR
    R["POST /api/tutor/chat<br/>{ conversationId, prompt }"] --> V{"valid?"}
    V -- no --> E400["400 · no model call"]
    V -- yes --> G["history = memory.get(id)<br/>(a copy)"]
    G --> A["messages =<br/>SystemMessage(tutor prompt)<br/>+ history as Human/AIMessage<br/>+ HumanMessage(prompt)"]
    A --> T["[trace] log"]
    T --> M["Gemini (ChatGoogle)<br/>30 s timeout"]
    M -- "error / empty" --> E502["502 · history unchanged"]
    M -- "reply" --> S["memory.append(id,<br/>[user, assistant])"]
    S --> OK["200 { conversationId, response }"]

    subgraph memory ["memory (MEMORY_MODE)"]
      direction TB
      S1["stateless: get → [] · append → ignored"]
      S2["array: get → ALL messages · append → push to shared array"]
      S3["map: get → Map.get(id) copy · append → this id only"]
    end
    G -.-> memory
    S -.-> memory
```

**Key design decisions**

- **Current prompt kept out until success.** The controller reads a copy of the history, appends the current prompt only to the message list it sends, and stores `[user, assistant]` in **one** `append` call after a non-empty reply. So the prompt appears exactly once in model input, and a conversation never holds a question without its answer.
- **Copies, not references.** `get` returns fresh `{ role, content }` objects; `append` stores frozen copies. Nothing outside the service can push to, reorder or empty a conversation's array (tested).
- **Unseen IDs.** Reading an ID that has never been used returns `[]` and **does not create a Map entry**. The entry is created by the first successful `append`. So invalid and failed requests never add keys, and a brand-new conversation needs no "create" call: the client simply picks a new ID (for example a UUID).
- **Batch validation.** `append` checks every message (role `user` / `assistant`, non-empty string content) before storing any of them; one bad message stores nothing.
- **The system prompt is never stored.** It is added in front of the history on every call, so changing the prompt applies to existing conversations and it can't be duplicated.
- **Created once.** The `ChatGoogle` client and the memory are created at startup (`src/index.js`) and shared by every request. `createApp({ model, memory })` takes both as parameters, so tests run the real routes and memory with a fake model, and a new app with a new memory is exactly what a restart gives you.

<details>
<summary><b>Project structure</b></summary>

<br/>

```
01-memory-tutor/
├── src/
│   ├── index.js                  # config, model (or the failing stand-in), memory by MEMORY_MODE, listen
│   ├── app.js                    # createApp({ model, memory, logger }): routes, JSON 400 for bad bodies, 404
│   ├── config.js                 # loads and checks env vars (fails fast, never prints values)
│   ├── llm.js                    # ChatGoogle factory, invokeModel (timeout), usage and truncation readers
│   ├── failingModel.js           # --simulate-provider-failure stand-in
│   ├── memory/
│   │   ├── statelessMemory.js    # stage 1: stores nothing
│   │   ├── arrayMemory.js        # stage 2: ONE module-level array (unsafe on purpose)
│   │   ├── historyService.js     # stage 3: Map keyed by conversationId
│   │   ├── messages.js           # stored message shape, validation, copies
│   │   └── index.js              # createMemory(mode), MEMORY_MODES, startup summaries
│   ├── prompts/tutorPrompt.js    # tutor system prompt (labelled sections)
│   ├── tutor/
│   │   ├── tutorController.js    # validate → history → assemble → model → store; DELETE
│   │   ├── buildModelMessages.js # System + history + current Human message
│   │   ├── historyWindow.js      # latest N stored messages, whole pairs only
│   │   ├── contextPlan.js        # window + rolling summary: what to send this turn
│   │   ├── summarizer.js         # the short summariser call (never throws)
│   │   ├── normalizeText.js      # trim + collapse long runs of blank lines (code fences untouched)
│   │   └── trace.js              # model-input trace and [tokens] line
│   ├── routes/
│   │   ├── tutor.js              # POST /chat, DELETE /conversations/:id, GET /health
│   │   └── validation.js         # conversationId and prompt rules
│   └── utils/logger.js           # tagged console logger, seconds, plural, oneLine
├── test/
│   ├── memory/                   # bonus: node:test + node:assert only, no other dependency
│   └── *.test.js                 # HTTP (supertest + fake model), trace, tokens, config, prompt
├── scripts/demo.sh               # curl runner: cases 1–13, stage comparison, array leak, token usage
├── screenshots/                  # terminal captures of the live run
└── media/                        # demo video
```

</details>

---

## What the model sees

The same two turns in one conversation, *"My preferred language is JavaScript."* then *"Which language do I prefer?"*, with chat B having said *"My preferred language is Python."* in between.

**Stage 1 · stateless** (turn 2 in chat A)

| # | Role | Content | Source |
| :-: | --- | --- | --- |
| 1 | system | tutor prompt | `prompts/tutorPrompt.js` |
| 2 | user | Which language do I prefer? | current prompt |

→ 2 messages. The tutor can't know; it says so and asks.

**Stage 2 · array** (turn 2 in chat A)

| # | Role | Content | Source |
| :-: | --- | --- | --- |
| 1 | system | tutor prompt | `prompts/tutorPrompt.js` |
| 2 | user | My preferred language is JavaScript. | shared array (chat A) |
| 3 | assistant | *(reply about JavaScript)* | shared array (chat A) |
| 4 | user | My preferred language is Python. | shared array (**chat B**) |
| 5 | assistant | *(reply about Python)* | shared array (**chat B**) |
| 6 | user | Which language do I prefer? | current prompt |

→ 6 messages, two of them from another conversation. The answer may well be "Python".

**Stage 3 · map** (turn 2 in chat A)

| # | Role | Content | Source |
| :-: | --- | --- | --- |
| 1 | system | tutor prompt | `prompts/tutorPrompt.js` |
| 2 | user | My preferred language is JavaScript. | `Map.get("chat-a")` |
| 3 | assistant | *(reply about JavaScript)* | `Map.get("chat-a")` |
| 4 | user | Which language do I prefer? | current prompt |

→ 4 messages, all from chat A. Chat B's turn is in `Map.get("chat-b")` and never sent here.

The HTTP tests assert these exact role sequences (`system, human, ai, human` …) for each stage.

**With the history window** (default 12 messages, map and array modes; stateless is unaffected): on turn 10 of one conversation, 18 messages are stored but only the latest 12 are sent.

| # | Role | Content | Source |
| :-: | --- | --- | --- |
| 1 | system | tutor prompt | `prompts/tutorPrompt.js` |
| – | – | turns 1–3 (6 messages) | **stored, not sent** |
| 2–13 | user / assistant | turns 4–9 (6 pairs, in order) | `Map.get("chat-a")`, latest 12 |
| 14 | user | turn 10's prompt | current prompt |

The window is counted in stored messages and never splits a user/assistant pair. With the summary off, a fact from a turn that has left the window (for example a language preference stated in turn 1) is no longer visible to the model; with the summary on (the default) it survives in the summary. The brief's acceptance tests stay well inside 12 messages; with `HISTORY_WINDOW_MESSAGES=0` every stored message is sent, exactly as in the tables above.

---

## Token budget (beyond the brief)

> [!IMPORTANT]
> Not required by the brief. The brief's baseline is "send the full history every turn"; this app runs on a free, rate-limited Gemini model, so it adds the savings below. The window size **12**, the rolling summary and the output cap **800** are **our own defaults**, not values from the brief (the brief lists summarisation as reserved for later classes and not required). To reproduce the brief's exact behaviour: `HISTORY_WINDOW_MESSAGES=0 SUMMARY_ENABLED=false npm start` (a test checks that the model then receives the full stored history and a single system message).

| Technique | What it saves | Trade-off | Where |
| --- | --- | --- | --- |
| **Token usage line** | Nothing by itself; makes cost visible. One `[tokens]` line per successful call with Gemini's real `in`, `out`, `cached`, `total` and the window, never an estimate | Only as accurate as the provider's report; `usage not reported` when absent | `llm.js` `readUsage`, `trace.js` |
| **History window** (`HISTORY_WINDOW_MESSAGES`, default 12) | Input tokens stop growing after 6 turns: each call sends at most 12 stored messages | Without the summary, facts from older turns are forgotten by the model (still stored). `0` = no limit | `tutor/historyWindow.js` |
| **Rolling summary** (`SUMMARY_ENABLED`, default on) | Older turns are not lost when they leave the window: once `SUMMARY_MIN_BATCH` messages (default 4) have left it, one short call (output ≤ 200 tokens) folds them and the previous summary into a summary of at most ~120 words, sent as a second system message. Input stays roughly flat while facts like "prefers JavaScript" survive | One extra model call every couple of turns (counts against the rate limit); a summary can drop a detail. If the call fails or returns nothing, the chat still answers: those turns are sent in full instead. The summary is saved only after the tutor's reply succeeds | `tutor/contextPlan.js`, `tutor/summarizer.js`, `prompts/summaryPrompt.js` |
| **Output cap** (`MAX_OUTPUT_TOKENS`, default 800) | Bounds the cost and latency of each reply | A long answer can be cut off; it is still returned and stored, and logged as `reply truncated at cap` | `llm.js` |
| **Concise system prompt** | About 610 characters (roughly 150 tokens), sent on every call; asks for at most ~150 words and one small example by default | Shorter default answers; the student can ask for more | `prompts/tutorPrompt.js` |
| **Stable prefix** | Lets Gemini's implicit caching reuse the start of the request: the system prompt is first and byte-identical on every call, history is append-only and the current prompt is last. Reused tokens show as `cached` | None in code; caching is decided by the provider. Once the window slides, the start of the history changes and less can be reused | `buildModelMessages.js` (tested) |
| **Whitespace normalisation** | Trims prompts and replies and collapses runs of 3+ blank lines to one before they are sent and stored | Only blank lines are touched; indentation and everything inside ```` ``` ```` / `~~~` fences stay exactly as written | `tutor/normalizeText.js` |

**How the usage is read.** `@langchain/google` puts Gemini's `usageMetadata` on the returned `AIMessage` as `usage_metadata`: `input_tokens` (`promptTokenCount`), `output_tokens` (`candidatesTokenCount` + `thoughtsTokenCount`, so any thinking tokens count as output), `total_tokens` (`totalTokenCount`) and `input_token_details.cache_read` (`cachedContentTokenCount`). A reply cut off at the cap has `response_metadata.finish_reason = "MAX_TOKENS"` (mapped to `normalized_finish_reason = "length"`); either marks it truncated.

**Model input with the summary** (window 12, summary on):

```mermaid
flowchart LR
    A["[system] tutor prompt<br/>(identical every call)"] --> B["[system] summary of older turns<br/>(≤ ~120 words, rolling)"] --> C["latest 12 stored messages<br/>(whole pairs, word for word)"] --> D["[user] current prompt<br/>(exactly once)"]
```

The summary is a second `SystemMessage`; `@langchain/google` puts every system message, in order, into Gemini's `systemInstruction`, so the tutor prompt stays the identical first part. Storage keeps every message; only the model input is shortened.


**What it looks like** (`HISTORY_WINDOW_MESSAGES=4 SUMMARY_MIN_BATCH=2`, `scripts/demo.sh tokens`): `in` rises on the first turns as the history grows; from turn 4 a `[memory] … summarised 2 older messages · summary N words` line appears, the trace shows `[summary] "…" (covers N earlier messages)` instead of those messages, and `in` stays roughly flat. Turn 7 asks about turn 1, which has left the window, and is answered from the summary.

---

## API reference

### `POST /api/tutor/chat`

| Field | Type | Required | Rules |
| --- | --- | :-: | --- |
| `conversationId` | string | ✔ | 1–100 characters: letters, digits, `-` or `_` (UUIDs pass). Not trimmed: `" chat-1"` is invalid. |
| `prompt` | string | ✔ | Non-empty after trimming, at most 4,000 characters. Normalised (trimmed; runs of 3+ blank lines outside code fences collapsed) before it is sent and stored. |

Unknown fields are ignored.

| Status | When | Body |
| :-: | --- | --- |
| `200` | Non-empty reply from the model; the user + assistant pair was stored | `{ "conversationId": "<same>", "response": "<Markdown text>" }` |
| `400` | Missing, `null`, non-string or badly formed `conversationId`; missing, non-string, empty, whitespace-only or over-long `prompt`; body not a JSON object; malformed JSON; body over 32 KB. **No model call, nothing stored.** | `{ "error": "<what is wrong>" }` |
| `502` | Provider error, timeout, or empty reply. **History unchanged.** | `{ "error": "The tutor couldn't reply. Nothing was saved." }` |

```bash
curl -s -X POST http://localhost:8301/api/tutor/chat \
  -H 'Content-Type: application/json' \
  -d '{"conversationId":"chat-a","prompt":"Simplify the previous example."}'
```

### `DELETE /api/tutor/conversations/:id`

| Status | When | Body |
| :-: | --- | --- |
| `204` | History cleared. An unknown ID is also `204`: the result (no history) is the same, so the call is idempotent. Reusing the ID starts an empty history. | empty |
| `400` | The ID breaks the rule above | `{ "error": "The conversation id in the URL must be 1–100 characters …" }` |

What "clear" does depends on the stage:

| Stage | Effect |
| --- | --- |
| map | Deletes that one Map entry. Every other conversation is untouched (tested). |
| array | Empties the **shared** array, so it wipes **every** conversation. The array stores no conversation ID, so there is no way to remove only chat A's messages. Clearing is therefore unsafe in this stage too: one user's "New chat" deletes everyone's history. This is part of why stage 2 is replaced. |
| stateless | No-op `204`: nothing is stored, so there is nothing to clear. |

### `GET /api/tutor/health` (extra)

`200 { "status": "ok", "memoryMode": "map", "historyWindowMessages": 12 }`. `scripts/demo.sh` uses it to check the server runs the stage and window a case needs.

Errors never contain stack traces, provider messages or keys.

---

## Limits explained

<details open>
<summary><b>Why ID partitioning is not authentication</b></summary>

<br/>

The conversation ID decides **which** history is used; it says nothing about **who** is asking. Anyone who sends `"conversationId": "chat-a"` gets chat A's history in the model input (and can probe it with "what did I say earlier?"), and anyone can `DELETE` it. IDs that are hard to guess, such as UUIDs, make accidental collisions unlikely, but an ID that leaks (logs, screenshots, a shared link) is enough to read and erase the conversation. Real isolation needs authentication (who is the user?) and authorization (does this user own this conversation?), with the conversation stored against the user's account. This is a local, single-user classroom app and implements neither; that is a deliberate scope limit, not a security feature.

</details>

<details open>
<summary><b>Why memory is lost on restart</b></summary>

<br/>

The array and the Map are ordinary JavaScript objects in the Node.js process's memory (RAM). Stopping, crashing or redeploying the process frees that memory; the next process starts with an empty array and an empty Map. `npm run dev` (`node --watch`) restarts on every file save, so it clears every conversation too. Nothing is written to disk. Persistence needs a store outside the process, such as a database (Assignment 03). The restart behaviour is shown live (case 13) and in a test that builds a new app with a new Map.

</details>

<details open>
<summary><b>Why the array (and each Map entry) can grow without bound</b></summary>

<br/>

Every successful turn adds two messages and nothing ever removes them except a clear. In stage 2 the single array collects every turn of every conversation for as long as the process runs; in stage 3 each conversation's array grows with its own turns, and the Map gains one entry per new conversation ID. Two costs follow: **memory** (the process holds every message ever sent until restart), and **context** (the whole history is sent on every call, so each request gets slower and more expensive, and a long conversation eventually exceeds the model's context window and starts failing with `502`). Beyond the brief, the [history window](#token-budget-beyond-the-brief) bounds the **context** cost: at most 12 stored messages are sent per call. It does not bound **memory**: storage keeps every message so a UI can still show the whole conversation. A per-conversation storage cap or expiring idle conversations would bound that and are not implemented.

</details>

<details open>
<summary><b>Concurrent turns in the same conversation</b></summary>

<br/>

If two requests for the same ID arrive before the first reply returns, both read the **same** history snapshot, so the second one doesn't see the first question. Each stores its own pair when its reply arrives, in the order the replies finish, which may differ from the order the questions were sent. Because Node.js runs JavaScript on one thread and each `append` stores the user and assistant messages together synchronously, pairs never interleave or tear; the risk is only out-of-order turns and answers that ignore a parallel question. A chat UI avoids it by disabling Send while a reply is pending; a server-side fix would be a per-conversation queue or rejecting a second in-flight turn. Different conversation IDs never affect each other in map mode.

</details>

---

## Live results

| # | Scenario | Request | Expected | Result | |
| :-: | --- | --- | --- | --- | :-: |
| 1 | Chat A: preference | `chat-a` · `I am a beginner. My preferred language is JavaScript.` | Acknowledged; trace 2 messages | ✅ Acknowledged; trace 2 messages | [📷](screenshots/03-map-isolation.png) |
| 2 | Chat A: recall | `chat-a` · `Which language do I prefer?` | **JavaScript**; trace 4 messages | ✅ “you prefer **JavaScript**”; trace 4 messages | [📷](screenshots/03-map-isolation.png) |
| 3 | Chat B: preference | `chat-b` · `I am a beginner. My preferred language is Python.` | Acknowledged; trace 2 messages (nothing from A) | ✅ Acknowledged; trace 2 messages, nothing from A | [📷](screenshots/03-map-isolation.png) |
| 4 | Chat B: recall | `chat-b` · `Which language do I prefer?` | **Python**, not A's information | ✅ “You prefer **Python**”; trace 4 messages, only B's | [📷](screenshots/03-map-isolation.png) |
| 5 | Example | `chat-a` · `Explain closures with a small example.` | Short JavaScript example in a fenced block | ✅ `makeCounter` closure in a fenced JavaScript block | [📷](screenshots/04-simplify-previous.png) |
| 6 | Simplify previous | `chat-a` · `Simplify the previous example.` | Uses the previous assistant message | ✅ Simpler `createGreeter` version; trace 8 messages incl. the closure reply | [📷](screenshots/04-simplify-previous.png) |
| 7 | Clear chat A | `DELETE /api/tutor/conversations/chat-a` | `204`; `cleared 8 messages · other conversations untouched` | ✅ `HTTP 204`; `cleared 8 messages · other conversations untouched` | [📷](screenshots/05-clear-a.png) |
| 8 | Chat A after clear | `chat-a` · `Which language do I prefer?` | Empty previous history (trace 2 messages); doesn't know | ✅ Trace 2 messages; “You haven't told me your preferred programming language yet!” | [📷](screenshots/05-clear-a.png) |
| 9 | Chat B after clearing A | `chat-b` · `Which language do I prefer?` | B history unaffected: **Python** | ✅ Trace 6 messages; “You prefer **Python**” | [📷](screenshots/05-clear-a.png) |
| 10 | Missing ID | `{"prompt":"Which language do I prefer?"}` | `400` | ✅ `400` `conversationId is required.`, no model call | [📷](screenshots/06-validation.png) |
| 11 | Empty prompt | `chat-a` · `"   "` | `400` | ✅ `400` `prompt must not be empty or whitespace only.`, no model call | [📷](screenshots/06-validation.png) |
| 12 | Model failure | `npm run start:provider-fail`; two turns on `chat-fail` | `502` both; second trace still 2 messages; `history unchanged` | ✅ `502` both; second trace still 2 messages; `history unchanged (0 messages)` | [📷](screenshots/07-provider-failure.png) |
| 13 | Restart | restart, then `chat-a` and `chat-b` ask the language | All Map histories gone: both traces 2 messages | ✅ Both traces 2 messages; neither chat knows its language | [📷](screenshots/08-restart.png) |
| S1 | Stage: stateless | `scripts/demo.sh stage stateless` | Turn 2: 2 messages; doesn't know the language | ✅ Turn 2: 2 messages; “You haven't told me your preferred programming language yet!” | [📷](screenshots/01-stage-stateless.png) |
| S2 | Stage: array | `scripts/demo.sh stage array` | Turn 2: 4 messages; recalls JavaScript (from the shared array) | ✅ Shown by L: `leak-b`'s first turn reaches the model as 4 messages from the shared array | [📷](screenshots/02-array-leak.png) |
| S3 | Stage: map | `scripts/demo.sh stage map` | Turn 2: 4 messages; recalls JavaScript (from its own history) | ✅ Shown by cases 1–2: turn 2 is 4 messages from `chat-a`'s own history; recalls JavaScript | [📷](screenshots/03-map-isolation.png) |
| L | Array leak | `MEMORY_MODE=array`, `scripts/demo.sh leak` | `leak-b`'s trace contains `leak-a`'s synthetic name (Misha) and the reply uses it | ✅ `leak-b` trace contains “My name is Misha…”; reply: “Your name is Misha, and you are learning Rust” | [📷](screenshots/02-array-leak.png) |
| T | Token usage (beyond the brief) | `HISTORY_WINDOW_MESSAGES=4 SUMMARY_MIN_BATCH=2 npm start`, `scripts/demo.sh tokens` | `[tokens]` line every turn; from turn 4 a `[memory] summarised` line and `[summary]` in the trace; `in` stays roughly flat; turn 7 recalls turn 1's preference from the summary | ✅ `in` 149 → 292 → 417, then 459 → 505 → 540 → 595 with `summary yes`; four `[memory] summarised 2 older messages` lines (25–40 words); turn 7: “your preferred language is **JavaScript**, and your level is **beginner**” | [📷](screenshots/09-token-usage.png) |

Cases 1–13 cover every acceptance test in the brief (1–4 the two chats, 6 the previous example, 7–9 clear and isolation, 13 restart, 10–11 validation, 12 model failure). S1–S3 compare the model input at each stage; L demonstrates the shared-history risk; T shows the token budget. All data is synthetic.

<!-- CASES -->

---

## Bonus: dependency-free unit tests

The brief's bonus: unit tests for the memory service with Node's built-in test runner. `test/memory/*.test.js` import only `node:test`, `node:assert/strict` and the module under test: no supertest, no LangChain, no other package.

| File | Tests | Covers |
| --- | :-: | --- |
| `historyService.test.js` | 15 | append/get order; append return value and `count`; **`get` returns copies** (mutating the result, its objects or its length changes nothing); **`append` stores copies**; **isolation between IDs** (exact, case-sensitive IDs); **clearing one leaves the others**; a cleared ID starts empty; **unseen ID**: `get` → `[]` without creating an entry, `clear` → `0`; first append creates the entry; a bad batch stores nothing; bad roles, empty batches, bad IDs; two services share nothing (restart) |
| `arrayMemory.test.js` | 8 | **Leakage, as explicit passing tests**: chat B reads chat A's synthetic name; all conversations interleaved in one list; separate `createArrayMemory()` calls still share one array; **clearing A wipes B**; unbounded growth (50 conversations → 100 messages); still copies and validates |
| `statelessMemory.test.js` | 6 | Stores nothing, still validates; `createMemory` offers exactly the three stages with the same interface; each Map memory is independent; unknown mode rejected |

```bash
node --test "test/memory/*.test.js"   # 29 tests, no dependencies beyond Node.js
```

---

## Requirements checklist

- [x] Stage 1: stateless behaviour with system + current user message only (`MEMORY_MODE=stateless`)
- [x] Stage 2: a single module-level JavaScript array of role/content pairs; shared-history risk demonstrated with synthetic data (test, trace, `scripts/demo.sh leak`)
- [x] Stage 3: a `Map` keyed by conversation ID in a separate history service (`get` / `append` / `count` / `clear` / `has`, copies only); unseen-ID handling decided and documented
- [x] System prompt, matching historical user/assistant messages and the current prompt passed to LangChain in chronological order; current prompt exactly once
- [x] Both messages stored only after a successful non-empty response; `400` for invalid ID or prompt before any model call; `502` for provider failure or empty output
- [x] Clearing one conversation leaves others untouched; no cross-conversation history in map mode
- [x] Terminal trace comparing model inputs at each stage, with short previews only; no credentials or full conversations logged
- [x] Explanations: ID partitioning vs authentication, memory lost on restart, unbounded growth, concurrent turns
- [x] **Bonus:** dependency-free unit tests for the memory service with Node's test runner
- [x] `.env.example`, README, demo script, offline tests
- [x] *Beyond the brief:* token usage line, history window, rolling summary, output cap, concise prompt, stable prefix, whitespace normalisation (opt-out documented)
- [x] Live run with screenshots and a captioned demo video

---

## Tests

```bash
npm test    # 137 tests, offline: a fake model stands in for Gemini
```

| File | Tests | Covers |
| --- | :-: | --- |
| `test/memory/*.test.js` | 29 | Bonus unit tests (above) |
| `test/chat.test.js` | 39 | `200` shape and trimming; UUID IDs; Markdown and content-part replies; abort signal passed; **exact role sequence sent to the model in each stage** (stateless `system, human`; array includes the other conversation; map `system, human, ai, human, ai, human` with the prompt once); B never sees A; "simplify the previous example" carries the previous assistant reply; system prompt never stored; **every `400`** (13 body cases, malformed JSON, non-JSON, oversized) with no model call and nothing stored; boundaries (100-char ID, 4,000-char prompt); **`502` for provider error, empty, whitespace-only and timeout with history unchanged** and no error details leaked; a failed first turn creates no entry; array failure leaves the shared array unchanged; **restart** (new app + new Map → every history empty); health; JSON 404 |
| `test/clear.test.js` | 6 | `204` with empty body and an empty next turn; **clearing A leaves B's history and B's next model input unchanged**; unknown ID `204` and idempotent; invalid ID `400` clears nothing; stateless no-op; array clear wipes B |
| `test/trace.test.js` | 10 | Trace format, 50-character one-line previews, long-history collapsing, quoting; the exact `[trace]` and `[tutor]` lines for map, stateless and array (leak visible in the trace); failure, timeout and empty-reply lines; provider error text never logged |
| `test/tokens.test.js` | 25 | Usage read from `usage_metadata` (cached and total defaults; missing or malformed → `null`, never estimated); truncation from `MAX_TOKENS` / `length`; `[tokens]` line format, per call, missing metadata, truncated reply still returned and stored, none on failure; window keeps whole pairs, never starts with an assistant message, `0` = unlimited, storage keeps the full history, current prompt always sent, works in array mode; **opt-out (`0`) sends the full stored history with no extra system message**; acceptance recall and "simplify" still pass with the default window; **system message byte-identical across calls and conversations**, append-only prefix, prompt short and free of per-request text; whitespace normalisation (blank runs, CRLF, code fences untouched) on prompts and replies |
| `test/summary.test.js` | 16 | Planning (off, unlimited, below batch, due batch, incremental); summary sent as a second system message after the unchanged tutor prompt; summariser input = previous summary + newly dropped messages; summariser failure or empty summary → chat still 200 with the turns sent in full; failed tutor call commits neither turn nor summary; DELETE clears the summary; per-conversation summaries; summary off = plain window; brief baseline (window 0, summary off) = full history and one system message; trace and token lines; health |
| `test/units.test.js` | 12 | Config defaults, modes, fail-fast without printing values; ID and prompt validation; `buildModelMessages` order; prompt sections and rules; `messageText`; the failing model |
