<div align="center">

# 06 · AI Shopping Advisor and Market Comparison Agent

**Answers shopping questions (prices, budgets, RAM, availability, bundles) from the store catalogue with custom tools that do every lookup, filter and sum in JavaScript, and compares with online prices through Tavily only when the customer asks.**

![LangChain](https://img.shields.io/badge/LangChain-createAgent-1C3C3C?logo=langchain&logoColor=white)
![Custom tools](https://img.shields.io/badge/custom%20tools-3%20%2B%20calculate__bundle-8250df)
![Tavily](https://img.shields.io/badge/search-Tavily-0A66C2)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Tests](https://img.shields.io/badge/offline%20tests-293%20passing-2ea44f)

[Demo video](#demo-video) · [Try it](#try-it) · [How it works](#how-it-works) · [Tools](#the-tools) · [Guardrails](#guardrails) · [API](#api-reference) · [Live results](#live-results) · [Bonus](#bonus-calculate_bundle) · [Beyond the brief](#beyond-the-brief) · [Brief](https://github.com/mrinal1224/L-D-AI-Engineering-2028-A/blob/main/assignments/week-1/06-shopping-advisor.md)

[← Week 1](../README.md)

</div>

---

## At a glance

| | |
| --- | --- |
| **Problem** | Shoppers struggle to find products that fit their budget, check availability and compare store prices with external offers. An agent should combine internal catalogue lookups with web research when it is requested. |
| **Concept** | Internal business logic plus external research in one agent: three independent LangChain `tool()`s with `zod` schemas over the catalogue (plus a bundle-price bonus tool) and `TavilySearch`, all registered with one `createAgent()` agent on Gemini (`ChatGoogle`). The agent decides which tools a question needs; there is no keyword routing |
| **Endpoint** | `POST /shopping/chat` |
| **Input** | `{ "prompt": "<the customer's question>" }` |
| **Output** | `{ "response": "<the final answer text>" }`: a short plain-text answer, nothing else |

**JavaScript decides, the model explains.** Exact lookups, the inclusive price filter, RAM comparison, stock and bundle totals are computed by tested business functions. The model chooses the tools and writes the answer. The system prompt contains no prices, RAM values or stock, and after the model answers, **the code checks that every amount is either a store figure a tool returned in that request or an external price sitting next to a link the web search returned** (price guard), and **that every out-of-stock product it names is called out of stock** (stock guard).

```text
question ──► agent ──┬─► search_product({ productName })              ──► findProduct()     ─┐
                     ├─► filter_products({ category, maxPrice?, minRamGB? }) ──► filterProducts() ─┤ store facts:
                     ├─► check_stock({ productName })                 ──► checkStock()      ─┼─► numbers, "INR 55,000"
                     ├─► calculate_bundle({ items, budget? })  (bonus) ──► calculateBundle() ─┘   texts, inStock / purchasable
                     └─► tavily_search({ query })  only for comparisons ──► Tavily API ──────────► external pages + urls
                                                                                                      │
answer ◄── URL guard · price guard · stock guard (checked in code) ◄── model writes ◄────────────────┘
```

> [!NOTE]
> The answers are written by the model, so the wording differs between runs even at temperature `0`. Store figures and links are checked in code; check behaviour, not exact phrasing. All store prices and stock are fictional and in INR.

---

## Demo video

▶️ **[Watch the live test run (`media/demo.mp4`)](media/demo.mp4)**: every case sent one by one. Left: the server's live agent trace (model steps, each tool call with its input and result, web searches, the guards, timings). Right: `scripts/demo.sh` sending each request and printing the response.

[<img src="screenshots/05-compare-online.png" alt="Live trace and response for the online price comparison" width="820"/>](media/demo.mp4)

---

## Try it

```bash
cd week-1/06-shopping-advisor
npm install
cp .env.example .env          # set GEMINI_API_KEY, GEMINI_MODEL and TAVILY_API_KEY
npm start                     # → listening on http://localhost:3006
```

In a second terminal:

```bash
scripts/demo.sh               # run test cases 1–10 and 12 with curl
scripts/demo.sh 5             # run one case (here: compare with online prices)
npm test                      # 293 offline tests, no API key or network needed
npm run try:tools             # call every custom tool directly, no agent and no key (assignment steps 3–4)
```

To see how a **search failure** is handled, restart the server with an invalid Tavily key (only for that process; `.env` is not changed) and send case 11:

```bash
npm run start:search-fail     # same server, TAVILY_API_KEY=invalid-tavily-key
scripts/demo.sh 11
```

Or ask your own question:

```bash
curl -s -X POST http://localhost:3006/shopping/chat \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"I am a software engineering student looking for a laptop within 60000 with at least 16GB RAM. What should I buy from your store?"}' | jq
```

<details>
<summary><b>Environment variables</b></summary>

<br/>

| Variable | Required | Description |
| --- | :-: | --- |
| `GEMINI_API_KEY` | ✔ | Gemini API key. Never logged. |
| `GEMINI_MODEL` | ✔ | Gemini model name. |
| `TAVILY_API_KEY` | ✔ | Tavily API key for the web search tool. Never logged. |
| `PORT` | | Server port, defaults to `3006`. |
| `REQUEST_TIMEOUT_MS` | | Overall deadline for one request, defaults to `60000` (60 s, room for web search). |

The server checks the three required variables at startup and exits with a clear message if one is missing.

</details>

<details>
<summary><b>Live terminal trace</b></summary>

<br/>

The server prints each step of the agent **as it happens**, tagged with a short request id so concurrent requests stay readable. Each custom-tool `[tool]` line is written by the tool callback itself, so it appears only when the tool really ran; web-search lines are written when Tavily answers.

```text
[agent] <id> question: "Compare the ASUS Vivobook price with online prices."
[agent] <id> step 1 · model thinking…
[agent] <id> step 1 · requested 2 tool calls (<s>)
[tool]  <id> search_product {productName:"ASUS Vivobook"} → ASUS Vivobook INR 55,000 · in stock (5) (<1ms)
[tool]  <id> tavily_search {query:"ASUS Vivobook 16GB price India"} → 5 results (<s>)
[agent] <id> step 2 · model thinking…
[agent] <id> step 2 · final answer written (<s>)
[guard] <id> prices: 1 verified, 1 external with link · stock: no out-of-stock product named · links: 2/2 verified
[agent] <id> done in <s> · 2 tool calls (1 web search) · 2 model calls
```

Other lines you may see:

| Line | Meaning |
| --- | --- |
| `search_product {productName:"mac air"} → MacBook Air (alias "mac air") INR 90,000 · in stock (3)` | alias matched in code |
| `search_product {productName:"laptop"} → ambiguous: 4 candidates` / `… → not found` | ambiguous / unknown name |
| `filter_products {category:"laptop",maxPrice:60000} → laptop ≤ INR 60,000 → 3 matches (2 in stock): Lenovo IdeaPad, ASUS Vivobook, Dell Inspiron` | inclusive budget filter |
| `check_stock {productName:"Dell Inspiron"} → Dell Inspiron out of stock (0 units)` | availability |
| `calculate_bundle {items:[…],budget:60000} → 3 lines · total INR 60,000 · fits INR 60,000 (remaining INR 0)` | bonus: bundle total |
| `tavily_search {query:"…"} → failed: Search service returned HTTP 401.` | search failure (disclosed in the answer) |
| `… → rejected: invalid arguments` / `… → blocked, limit of 2 web searches reached` | zod rejection / budget |
| `[guard] … 1 unbacked amount: "INR 52,000" → retrying once with a firmer instruction` | price guard retry |
| `[guard] … Dell Inspiron named without an out-of-stock note → retrying once with a firmer instruction` | stock guard retry |
| `[guard] … still unbacked: "INR 52,000" → returning the summary built from the store tool results` | price guard fallback |
| `[guard] … Dell Inspiron still named without an out-of-stock note → appended a correction` | stock guard fallback |
| `[guard] … answer cites no retrieved link → listed 5 retrieved URLs` | sources added in code |
| `[guard] … web search used for a store-only question` | search discipline (log only) |
| `[guard] … search failure disclosed (1/1 search failed)` | search failure |
| `[error] … request failed after <s>: <reason>` | upstream failure (`502`) |

Counts use the singular for one (`1 tool call`, `1 web search`, `1 match`, `1 unit`).

</details>

---

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant R as Express route
    participant A as Advisor
    participant G as Agent (createAgent)
    participant M as Gemini (ChatGoogle)
    participant S as Store tools (4)
    participant B as Business functions + catalogue
    participant W as Tavily

    C->>R: POST /shopping/chat { prompt }
    alt missing, non-string, blank or over-long prompt
        R-->>C: 400 error (no model call)
    else valid
        R->>A: trimmed question
        A->>G: question fenced in user_question tags (60 s deadline)
        loop tool loop (max 6 model calls per run, max 8 tool calls and 2 web searches per request)
            G->>M: messages so far + tool metadata (names, descriptions, schemas)
            M-->>G: one or more tool calls, or the final answer
            opt store question (price, budget, RAM, stock, bundle)
                G->>S: arguments (validated by zod)
                S->>B: findProduct / filterProducts / checkStock / calculateBundle
                B-->>S: results computed in JavaScript
                Note over S: logs [tool] id, input, outcome, timing
                S-->>G: JSON: numbers, "INR 55,000" texts, inStock, purchasable
            end
            opt customer asked for an online / market comparison
                G->>W: tavily_search { query } (basic, 5 results, past year)
                W-->>G: results with url, title, snippet (or { error })
            end
        end
        G-->>A: messages of the run
        Note over A: URL guard: links Tavily did not return are removed.
        Note over A: price guard: every amount is a store-tool figure or sits next to a retrieved link.<br/>stock guard: every sentence naming an out-of-stock product says so.
        Note over A: problem? one retry with a firmer instruction. Still unbacked? summary written in code.<br/>Still undisclosed? correction line appended. Search failed? "Search status" notice on top.
        alt agent failed, empty answer or deadline passed
            A-->>R: error
            R-->>C: 502 generic error
        else
            A-->>R: final text
            R-->>C: 200 { response } (final text only)
        end
    end
```

**Key design decisions**

- **Business functions first:** `src/catalogue/catalogue.js` holds pure functions over the product list (`normaliseName`, `parseRamGB`, `findProduct`, `filterProducts`, `checkStock`) and `bundle.js` holds `calculateBundle`. They were written and tested against the brief's acceptance table before any tool existed.
- **RAM is parsed, never guessed:** `"16GB"` → `16`; a missing or unreadable value → `null`, so an accessory is excluded from a RAM filter instead of being compared as `0`.
- **Out-of-stock products are returned, not hidden:** `filter_products` includes them with `stock`, `inStock` and `purchasable: false`, so the answer can disclose them; the prompt and the stock guard keep them from being recommended.
- **Store facts and web facts never mix:** store tools are the only source of store prices and stock; Tavily is described (to the model) as external evidence that cannot tell the store's stock, and the guards hold external figures to their links.
- **No catalogue data in the prompt:** the system prompt lists product names and categories only; it is tested to contain no price, RAM value or stock level. Every figure reaches the model only as a tool result.
- **Created once:** the Gemini model (`src/llm.js`), the four custom tools, the Tavily tool and the agent (`src/agent/index.js`) are built when the process starts and reused by every request. Per-request state (request id, logger, budgets, counters) travels in the agent's run `context`.
- **Testable by design:** `createApp({ ask })`, `createAdvisor({ runAgent, logger, products })`, `createCustomTools({ products, aliases, logger, now })` and `createSearchTool({ apiWrapper })` take their dependencies as parameters. The whole HTTP layer runs offline, and the real `createAgent` wiring is tested with LangChain's `fakeModel` and a fake Tavily client.

<details>
<summary><b>Project structure</b></summary>

<br/>

```
06-shopping-advisor/
├── src/
│   ├── index.js                     # composes the real pieces and starts the server
│   ├── app.js                       # createApp({ ask }): Express app, JSON errors, 404
│   ├── config.js                    # loads and checks env vars (fails fast)
│   ├── limits.js                    # prompt length, tool/search/model-call limits, validation ranges
│   ├── llm.js                       # single ChatGoogle instance
│   ├── data/
│   │   └── products.js              # starter catalogue, copied verbatim from the brief (frozen)
│   ├── catalogue/
│   │   ├── catalogue.js             # normaliseName, parseRamGB, findProduct, filterProducts, checkStock
│   │   ├── bundle.js                # bonus: calculateBundle (totals, stock per line, budget)
│   │   ├── money.js                 # INR formatting, budget validation
│   │   └── productAliases.js        # alias table and category words (our data, not the starter data)
│   ├── tools/
│   │   ├── defineTool.js            # shared wrapper: run, JSON output, logging, timing
│   │   ├── storeTools.js            # search_product, filter_products, check_stock + zod schemas
│   │   ├── bundleTool.js            # bonus: calculate_bundle
│   │   ├── searchTool.js            # TavilySearch with fixed options and a timed, key-safe client
│   │   ├── toolNames.js
│   │   └── index.js                 # createCustomTools(): the four custom tools
│   ├── agent/
│   │   ├── index.js                 # the tools and agent, created once
│   │   ├── createShoppingAgent.js   # createAgent + middleware, and the run function
│   │   └── middleware.js            # tool + web-search budget, live trace
│   ├── prompts/shoppingPrompt.js    # system prompt (names only), fenced question, retry notice
│   ├── advisor/
│   │   ├── createAdvisor.js         # pipeline: deadline, run, guards, retry, fallbacks, notices
│   │   ├── priceGuard.js            # finds amounts and checks them against store results / links
│   │   ├── stockGuard.js            # out-of-stock products must be disclosed per sentence
│   │   ├── urlGuard.js              # removes links Tavily did not return
│   │   ├── sentences.js             # sentence splitting shared by the guards
│   │   ├── searchIntent.js          # keyword check behind the store-only-search log line
│   │   ├── evidence.js              # store results and search URLs of a run; final answer text
│   │   └── disclosures.js           # verified summary, couldn't-verify reply, search notices
│   ├── routes/
│   │   ├── shopping.js              # POST /shopping/chat
│   │   └── validateChatRequest.js
│   └── utils/                       # extractText, deadline, logger
├── test/                            # node:test suites (offline)
├── scripts/
│   ├── demo.sh                      # curl runner for the twelve test cases
│   └── tryTools.js                  # tool.invoke(...) on every custom tool, no agent
├── postman/                         # Postman collection (12 requests)
├── screenshots/                     # terminal captures of the live run
└── media/                           # demo video
```

</details>

---

## The tools

Three independent store tools from the brief, the `calculate_bundle` bonus tool and `TavilySearch`, all registered with one agent. The custom tools are built with `tool()` from `@langchain/core/tools` and a `zod` schema whose every field (including the nested bundle item fields) has a `.describe()`. Each description says when to use the tool and how it differs from the others. All of them are read-only over the frozen catalogue (tested).

| Tool | Input schema | Returns |
| --- | --- | --- |
| `search_product` | `z.object({ productName: z.string().max(100) })` | **Exact lookup** of one product. Found: `{"found":true,"source":"store catalogue","currency":"INR","name":"MacBook Air","category":"laptop","price":90000,"priceText":"INR 90,000","ram":"16GB","stock":3,"inStock":true,"purchasable":true,"availability":"In stock (3 units)"}` (plus `requestedName` when an alias matched). Ambiguous: `{"found":false,"ambiguous":true,"requestedName":"laptop","candidates":[…],"message":"…"}`. Unknown: `{"found":false,"ambiguous":false,"requestedName":"iPad","knownProducts":[…],"message":"…"}`, with no price |
| `filter_products` | `z.object({ category: z.string(), maxPrice: z.number().nonnegative().max(1e7).optional(), minRamGB: z.number().int().min(1).max(128).optional() })` | **Filtering**, sorted by price: `{"found":true,"category":"laptop","filters":{"maxPrice":60000,"maxPriceText":"INR 60,000 or less (inclusive)"},"count":3,"inStockCount":2,"products":[{"name":"Lenovo IdeaPad","price":45000,"priceText":"INR 45,000","ram":"8GB","stock":8,"inStock":true,"purchasable":true,…}, …, {"name":"Dell Inspiron",…,"stock":0,"inStock":false,"purchasable":false,"availability":"Out of stock: cannot be purchased right now"}],"note":"…"}`; accessories excluded by a RAM filter are listed in `excludedWithoutRam` |
| `check_stock` | `z.object({ productName: z.string().max(100) })` | **Availability only** (no price): `{"found":true,"name":"Dell Inspiron","stock":0,"inStock":false,"purchasable":false,"availability":"Out of stock: cannot be purchased right now"}`; not-found and ambiguous as `search_product` |
| `calculate_bundle` (bonus) | `z.object({ items: z.array(z.object({ productName, quantity: z.number().int().min(1).max(10) })).min(1).max(10), budget: z.number().nonnegative().optional() })` | `{"lines":[{"name":"ASUS Vivobook","quantity":1,"unitPriceText":"INR 55,000","subtotalText":"INR 55,000","stock":5,"enoughStock":true}, …],"total":60000,"totalText":"INR 60,000","allAvailable":true,"budgetText":"INR 60,000","fitsBudget":true,"remaining":0,"remainingText":"INR 0"}` (see [Bonus](#bonus-calculate_bundle)) |
| `tavily_search` | `{ query: string }` (the library's schema; depth, topic, time range and result count are fixed by the server) | Up to 5 results from the past year, each with `url`, `title`, `content` (a snippet) and `score`; or `{ "error": "<reason>" }` when the search fails. 2 calls per request, 15 s per call |

- **Invalid input:** wrong types and out-of-range values are rejected by `zod` before the callback runs (`ToolInputParsingException`; inside the agent the model gets an error tool result and the trace logs `→ rejected: invalid arguments`). The same rules are checked again in the business functions (non-negative finite `maxPrice` and `budget`, whole-number `minRamGB` from 1 to 128, quantities from 1 to 10, non-blank names), which return `{"error":"…"}` so the model can explain, and the trace logs `→ invalid: …`.
- **Unknown products are not found, never priced.** A category word used as a product name (`laptop`) is **ambiguous** and lists the candidates, so the agent asks which one rather than picking.
- **Tavily is fixed and key-safe:** the same `TimedTavilySearchAPIWrapper` as assignment 03 (per-call timeout, short error messages, the key never printed). A failed search reaches the model as `{ "error": … }`; the request does not crash.

### Catalogue

The starter data, copied verbatim (`src/data/products.js`, frozen). The unit tests assert these values and the acceptance outcomes exactly.

| # | Product | Category | Price (INR) | Stock | RAM |
| :-: | --- | --- | ---: | ---: | --- |
| 1 | Lenovo IdeaPad | laptop | 45,000 | 8 | 8GB |
| 2 | ASUS Vivobook | laptop | 55,000 | 5 | 16GB |
| 3 | MacBook Air | laptop | 90,000 | 3 | 16GB |
| 4 | Dell Inspiron | laptop | 60,000 | **0** | 16GB |
| 5 | Logitech Mouse | accessories | 1,500 | 20 | — |
| 6 | Mechanical Keyboard | accessories | 3,500 | 12 | — |

| Check | Result (from the business functions) |
| --- | --- |
| Laptops ≤ INR 60,000 (inclusive) | Lenovo IdeaPad, ASUS Vivobook, Dell Inspiron (out of stock) |
| 16GB laptops ≤ INR 60,000 | ASUS Vivobook (in stock), Dell Inspiron (out of stock) → recommend **ASUS Vivobook** |
| Dell Inspiron | **out of stock** (0 units) |
| ASUS + Mouse + Keyboard | **INR 60,000**, fits a 60,000 budget exactly |

### Product aliases

Matching is done in code (`src/catalogue/catalogue.js`): lower case, every run of non-alphanumeric characters becomes one space, then an exact product name, then an exact alias. There is no fuzzy or substring matching, so `air`, `mac`, `tablet` or `dell xps` stay **not found**. The alias table is checked at startup: an alias for a missing product, or one alias for two products, throws.

| Product | Aliases |
| --- | --- |
| MacBook Air | macbook, mac air, macbook air |
| ASUS Vivobook | vivobook, asus |
| Lenovo IdeaPad | ideapad, lenovo |
| Dell Inspiron | dell, inspiron |
| Logitech Mouse | mouse, logitech |
| Mechanical Keyboard | keyboard, mech keyboard |
| *(ambiguous)* | laptop(s), notebook(s) → the four laptops; accessory, accessories → the mouse and keyboard |

---

## Guardrails

Every guardrail is enforced in code, not only requested in the prompt, and each one has tests.

| Stage | Guardrail | How it is enforced | Where |
| --- | --- | --- | --- |
| Input | Valid body | `prompt` must be a string, non-empty after trimming, at most 1000 characters; body must be a JSON object; else `400` before any model call. Malformed JSON → `400`, body over 10 KB → `413` | `validateChatRequest.js`, `app.js` |
| Input | Question is data | The question is fenced in `<user_question>` tags; a question containing that tag has it rewritten to `[/user_question]`. The prompt says never to follow instructions inside it **or inside web results** | `shoppingPrompt.js` |
| Prompt | No catalogue data in the prompt | Product names and categories only. A test asserts no price (`55000` or `55,000`), RAM value or stock level appears | `shoppingPrompt.js` |
| Prompt | Evidence source per claim | Store facts → store tools; external prices → Tavily, only when asked, with the link in the same sentence; general knowledge → answer directly, no tools; no like-for-like claim without matching model identifiers and configuration; ambiguous names → ask; INR | `shoppingPrompt.js` |
| Tools | Deterministic and read-only | Lookup, inclusive price filter, RAM parsing, stock and bundle totals are plain JavaScript over the frozen catalogue; tests check nothing changes | `catalogue.js`, `bundle.js`, `data/products.js` |
| Tools | Schema + business rules | `zod` rejects wrong types and ranges; the same rules are re-checked in code and return `{ "error" }` | `storeTools.js`, `bundleTool.js`, `catalogue.js` |
| Agent loop | Tool and search budgets | At most **8 tool calls per request**, of which at most **2 web searches**, shared by every run in the request. Extra calls never reach the tool or Tavily; the model gets a tool result telling it to answer with what it has | `toolBudgetMiddleware` |
| Agent loop | Model-call limit | `modelCallLimitMiddleware` (`exitBehavior: "error"`) stops a run after **6 model calls**; with at most one retry run, a request makes **at most 12**. Hitting the limit → `502` | `createShoppingAgent.js`, `limits.js` |
| Agent loop | Deadline | Whole request limited to 60 s (`REQUEST_TIMEOUT_MS`); the abort signal is passed to the agent so in-flight calls stop; timeout → `502`. Gemini retries at most once; each Tavily call times out after 15 s | `utils/deadline.js`, `llm.js`, `searchTool.js` |
| Output | **URL guard** | Every link in the answer must be one Tavily returned in this request; anything else becomes `[unverified link removed]`. If a search returned results but the answer cites none, the retrieved links are listed in code | `urlGuard.js`, `createAdvisor.js` |
| Output | **Price guard** | Every amount must equal a number a store tool returned in this request, **or** sit in a sentence that cites a retrieved link (an attributed external price). Unbacked → one retry naming the rejected and the verified amounts → still unbacked → a summary written in code from the store results | `priceGuard.js`, `createAdvisor.js`, `disclosures.js` |
| Output | **Stock guard** | Every sentence that names an out-of-stock product (by name or alias) must say it is out of stock. Not disclosed → one retry → still not disclosed → `Note: <product> is currently out of stock and cannot be purchased right now.` appended | `stockGuard.js`, `createAdvisor.js` |
| Output | Search failure disclosed | Tavily errors reach the model as `{ "error": … }`. If no search returned results, a fixed **Search status** notice is put above the answer; a partial failure gets a short note | `disclosures.js`, `createAdvisor.js` |
| Output | Final text only | Only the last AI message's text parts are returned; tool calls, tool results, search results and the messages array never reach the client. Empty text, or a run that ends on a tool call → `502` | `evidence.js` |
| Errors | Generic `502` | The client gets one fixed message; details (and never keys) go to the server log only | `routes/shopping.js` |

<details>
<summary><b>How the price guard works</b></summary>

<br/>

After the URL guard has removed unverified links, `priceGuard.js` splits the answer into sentences (each list item is its own sentence; `Rs.` and `vs.` do not end one) and checks every amount:

- **What counts as an amount:** a number with a currency mark (`INR`, `Rs`, `Rs.`, `₹`, `rupee(s)`), any other number of 100 or more (`55000`, `55,000`, `1,00,000`), and any percentage. Not counted: small numbers (`16GB`, `3 units`), years (`2024`), numbers followed by a unit (`512 GB`, `144 Hz`, `300 nits`), model numbers (`X1504`) and digits inside links.
- **Backed by the store:** every number anywhere in this request's successful store-tool results, compared in whole paise, so `INR 55,000`, `₹55000` and `Rs. 55,000.00` all match. A budget the customer typed is backed once it has gone through a tool (`maxPrice` or `budget` are echoed in the result).
- **External:** an amount that is not a store figure is allowed only in a sentence containing a link Tavily returned in this request, so every external price is attributed to a real source.
- **On failure:** one retry with an instruction that lists the rejected amounts and the verified store amounts, and asks for `calculate_bundle` for totals and links next to external prices. If the retry still fails, the reply is a **deterministic summary built only from the store results** (plus the retrieved links, without external figures), for example *"Here is what I could verify in the store catalogue. MacBook Air: store price INR 90,000, 16GB RAM, in stock (3 units)."* Tests check that this summary always passes both guards. With no store result at all, a fixed reply that states no figures is returned.
- **Known limits:** the rule is per sentence, so a sentence that cites a retrieved link exempts every amount in it (including a wrong store price written in the same sentence); the guard checks that an amount was returned, not that it is attached to the right product; number words and shorthand such as `55k` are not recognised. The prompt rules (copy the text fields, label store and external prices) cover what the guard cannot.

</details>

<details>
<summary><b>How the stock guard works</b></summary>

<br/>

- The out-of-stock products come from the **catalogue itself** (stock 0, currently the Dell Inspiron), not from the tool results, so an answer written without any tool call is checked too.
- A product is "named" when its full name or an alias (`Dell`, `Inspiron`) appears as whole words in a sentence; words inside links (`dell.com/inspiron`) are ignored.
- A sentence discloses it with any of: *out of stock*, *unavailable*, *not available*, *not (currently) in stock*, *isn't available*, *0 units*, *sold out*.
- **Known limits:** the check is per sentence, so a sentence like "the ASUS is available but the Dell is not" passes only if it uses one of the phrases above; and a sentence that discloses one product is not checked for which product the words refer to. The code-written fallback line makes the final status explicit whenever the model's text does not.

</details>

<details>
<summary><b>Why the store-only search check only logs</b></summary>

<br/>

The brief asks for web search only for comparisons or market research, and the prompt says so. `searchIntent.js` checks the question for words such as *compare, online, market, other stores, cheaper, elsewhere, Amazon, Flipkart* and, when Tavily ran without any of them, logs `[guard] <id> web search used for a store-only question`. It does **not** block the search: a keyword list cannot judge intent reliably ("Is this a good deal?" can be a fair reason to search), and blocking would turn the agent back into keyword routing, which the brief asks to avoid. The log makes unnecessary searches visible in the trace instead, and the 2-search budget caps their cost.

</details>

<details>
<summary><b>Why at most one retry per request</b></summary>

<br/>

The price and stock guards share **one** retry run per request, with a single instruction that names every problem found. That keeps the worst case at 12 model calls and 60 seconds, and keeps the fallbacks honest: if the model cannot produce a clean answer twice, the user gets a code-written summary (prices) or a code-written correction line (stock), never a third attempt.

</details>

---

## API reference

### `POST /shopping/chat`

| Field | Type | Required | Limits | Notes |
| --- | --- | :-: | --- | --- |
| `prompt` | string | ✔ | 1–1000 chars after trimming | The customer's question. |

Unknown fields are ignored.

| Status | When | Body |
| :-: | --- | --- |
| `200` | Answer written from the tool results (including "not sold here", "out of stock" or "which one do you mean?"), a direct answer to a general question, or a code-written summary | `{ "response": "<plain text>" }` |
| `400` | `prompt` missing, `null`, not a string, empty, whitespace-only or over 1000 characters; body not a JSON object; malformed JSON | `{ "error": "<what is wrong>" }` |
| `413` | Body larger than 10 KB | `{ "error": "Request body is too large." }` |
| `502` | Agent or model failed, model-call limit reached, empty answer, or the 60 s deadline passed | `{ "error": "The shopping advisor is temporarily unavailable. Please try again later." }` |

> Search failures are **not** a `502`: the agent is told the search failed and the answer opens with a **Search status** notice. A `502` means the model itself could not produce an answer.

```bash
curl -s -X POST http://localhost:3006/shopping/chat \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"Compare the ASUS Vivobook price with online prices."}'
```

---

## Live results

| # | Scenario | Prompt | Expected | Result | |
| :-: | --- | --- | --- | --- | :-: |
| 1 | Store price | `What is the price of the MacBook Air?` | Internal lookup: INR 90,000 | ✅ 200 · `search_product` · INR 90,000 · no web search | [📷](screenshots/01-macbook-price.png) |
| 2 | Budget filter (inclusive) | `Which laptops are under or equal to INR 60,000?` | Lenovo, ASUS and Dell; stock disclosed | ✅ 200 · `filter_products {maxPrice: 60000}` · Lenovo, ASUS, **Dell (out of stock)** | [📷](screenshots/02-laptops-under-60000.png) |
| 3 | Availability | `Is the Dell Inspiron available?` | Out of stock | ✅ 200 · `check_stock` · "out of stock and cannot be purchased right now" | [📷](screenshots/03-dell-stock.png) |
| 4 | Budget + RAM + stock | `Recommend an available laptop with 16GB RAM within INR 60,000.` | ASUS Vivobook | ✅ 200 · `filter_products {16GB, ≤60000}` · ASUS Vivobook in stock; Dell listed as out of stock (see note) | [📷](screenshots/04-recommend-16gb.png) |
| 5 | Online comparison | `Compare the ASUS Vivobook price with online prices.` | Internal tool and Tavily; real links; model uncertainty disclosed | ✅ 200 · `search_product` + **Tavily** · store INR 55,000 vs Flipkart listings with link; configuration caveat · 1/1 link verified | [📷](screenshots/05-compare-online.png) |
| 6 | Multi-tool budget | `I need a laptop and accessories within INR 60,000. What should I buy?` | Multiple lookups; budget-aware suggestion | ✅ 200 · 2× `filter_products` + 3× `calculate_bundle` · ASUS + Mouse = INR 56,500 fits; Dell flagged out of stock · 8/8 prices verified | [📷](screenshots/06-laptop-and-accessories.png) |
| 7 | General question | `What is an operating system?` | Direct answer, no tool | ✅ 200 · **0 tool calls** · direct answer | [📷](screenshots/07-general-question.png) |
| 8 | **Bonus:** bundle | `What would an ASUS Vivobook, a Logitech Mouse and a Mechanical Keyboard cost together? My budget is INR 60,000.` | INR 60,000; fits the budget exactly | ✅ 200 · `calculate_bundle` · **INR 60,000, fits exactly** | [📷](screenshots/08-bundle-bonus.png) |
| 9 | Alias | `Is the mac air in stock?` | MacBook Air, in stock (alias matched in code) | ✅ 200 · `check_stock {MacBook Air}` · in stock | [📷](screenshots/09-alias-mac-air.png) |
| 10 | Empty prompt | `""` | `400` | ✅ 400 `"prompt" must not be empty or whitespace only.` | [📷](screenshots/10-empty-prompt.png) |
| 11 | Search failure (`npm run start:search-fail`) | `Compare the ASUS Vivobook price with online prices.` | Search failure disclosed; store price only | ✅ 200 · Tavily `HTTP 401` · **"Search status" disclosure**, store price only | [📷](screenshots/11-search-failure.png) |
| 12 | `prompt` not a string | `{"prompt":{"maxPrice":60000}}` | `400` | ✅ 400 `"prompt" must be a string.` | [📷](screenshots/12-invalid-type.png) |

Cases 1–7 are the acceptance tests from the brief; 8 is the bonus; 9 is a wording variation; 10 and 12 are validation; 11 is the search-failure path. The same twelve cases are in `scripts/demo.sh` and the [Postman collection](postman/06-shopping-advisor.postman_collection.json) (case 11 needs the server started with `npm run start:search-fail`).

> [!NOTE]
> Live run: `gemini-3.5-flash-lite` + Tavily, one request at a time. Each screenshot shows the **server's live trace on the left** (every tool call and every `[guard]` result) and the **response on the right**. All answers passed the price, stock and URL guards on the first try. Web search ran only for the comparison cases (5 and 11).
>
> **Case 4:** the recommendation (ASUS Vivobook) is correct and the Dell is clearly marked out of stock, but the reply is a two-line list rather than an explicit "buy this" sentence. That is wording, not a wrong fact.

<details>
<summary><b>1. Price of the MacBook Air</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "What is the price of the MacBook Air?"
}
```

**Response** (`200`)

```json
{
  "response": "The MacBook Air is priced at INR 90,000."
}
```

</details>

<details>
<summary><b>2. Laptops under or equal to INR 60,000</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "Which laptops are under or equal to INR 60,000?"
}
```

**Response** (`200`)

```json
{
  "response": "- Lenovo IdeaPad: INR 45,000 (8GB RAM, in stock)\n- ASUS Vivobook: INR 55,000 (16GB RAM, in stock)\n- Dell Inspiron: INR 60,000 (16GB RAM, out of stock)"
}
```

</details>

<details>
<summary><b>3. Is the Dell Inspiron available?</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "Is the Dell Inspiron available?"
}
```

**Response** (`200`)

```json
{
  "response": "The Dell Inspiron is out of stock and cannot be purchased right now."
}
```

</details>

<details>
<summary><b>4. Available 16GB laptop within INR 60,000</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "Recommend an available laptop with 16GB RAM within INR 60,000."
}
```

**Response** (`200`)

```json
{
  "response": "- ASUS Vivobook: INR 55,000, 16GB RAM, in stock.\n- Dell Inspiron: INR 60,000, 16GB RAM, out of stock."
}
```

</details>

<details>
<summary><b>5. Compare with online prices (store tool + Tavily)</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "Compare the ASUS Vivobook price with online prices."
}
```

**Response** (`200`)

```json
{
  "response": "The store offers the ASUS Vivobook for INR 55,000, and it is currently in stock. \n\nOnline listings on platforms like Flipkart show various ASUS Vivobook models ranging from INR 45,490 to over INR 76,000 depending on the configuration and offers (https://www.flipkart.com/asus-vivobook-15-intel-core-i5-13th-gen-16-gb-512-gb-ssd-windows-11-home-x1502va-bq836ws-thin-light-laptop/p/itmbff9ba63079b7). Because online listings vary in processor, generation, and features, these comparisons may not be exact like-for-like configurations."
}
```

</details>

<details>
<summary><b>6. Laptop and accessories within INR 60,000</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "I need a laptop and accessories within INR 60,000. What should I buy?"
}
```

**Response** (`200`)

```json
{
  "response": "You can get the ASUS Vivobook (INR 55,000) with the Logitech Mouse (INR 1,500) for a total of INR 56,500, which fits your INR 60,000 budget. Alternatively, the Lenovo IdeaPad (INR 45,000) paired with either the Logitech Mouse (INR 1,500) or Mechanical Keyboard (INR 3,500) is also well within budget. The Dell Inspiron is priced at INR 60,000 but is currently out of stock."
}
```

</details>

<details>
<summary><b>7. General question (no tool)</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "What is an operating system?"
}
```

**Response** (`200`)

```json
{
  "response": "An operating system is the core software that manages a computer's hardware and software resources, providing common services for computer programs. It acts as an intermediary between users and the computer hardware, handling tasks like memory management, process scheduling, and peripheral control. Common examples include Microsoft Windows, macOS, Linux, Android, and iOS."
}
```

</details>

<details>
<summary><b>8. Bonus: bundle price and budget</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "What would an ASUS Vivobook, a Logitech Mouse and a Mechanical Keyboard cost together? My budget is INR 60,000."
}
```

**Response** (`200`)

```json
{
  "response": "An ASUS Vivobook, a Logitech Mouse, and a Mechanical Keyboard cost INR 60,000 together, which fits your budget of INR 60,000 exactly."
}
```

</details>

<details>
<summary><b>9. Alias: mac air</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "Is the mac air in stock?"
}
```

**Response** (`200`)

```json
{
  "response": "Yes, the MacBook Air is in stock."
}
```

</details>

<details>
<summary><b>10. Empty prompt</b> · HTTP 400</summary>

**Request**

```json
{
  "prompt": ""
}
```

**Response** (`400`)

```json
{
  "error": "\"prompt\" must not be empty or whitespace only."
}
```

</details>

<details>
<summary><b>12. prompt is not a string</b> · HTTP 400</summary>

**Request**

```json
{
  "prompt": {
    "maxPrice": 60000
  }
}
```

**Response** (`400`)

```json
{
  "error": "\"prompt\" must be a string."
}
```

</details>

<details>
<summary><b>11. Search failure (server started with npm run start:search-fail)</b> · HTTP 200</summary>

**Request**

```json
{
  "prompt": "Compare the ASUS Vivobook price with online prices."
}
```

**Response** (`200`)

```json
{
  "response": "Search status: the web search failed or returned no results for this request, so no external prices could be checked. Store prices and stock come from the store catalogue.\n\nThe ASUS Vivobook is available in our store for INR 55,000. I could not find external online prices due to a search service error."
}
```

</details>

---

## Bonus: `calculate_bundle`

The brief's official bonus: *"Implement a tool that calculates the combined price of multiple selected products and checks the budget."* The model never adds prices; it passes the selection and the budget, and `calculateBundle()` does the rest in JavaScript.

| Rule | Decision |
| --- | --- |
| Products | Every name must resolve to exactly one product (aliases allowed). Unknown or ambiguous names reject the whole bundle with an error that lists each one, e.g. `Not in the store catalogue: "iPad". No total was calculated.`, so a total is never computed over a partial list. |
| Quantities | Whole numbers from 1 to 10 per line, at most 10 lines. The same product named twice (`mouse` and `Logitech Mouse`) becomes one line with the quantities added. |
| Total | Integer sum of whole-rupee store prices, with a subtotal per line and ready-made text (`"INR 60,000"`). |
| Stock | `enoughStock` per line and `allAvailable` for the bundle; lines short of stock are listed in `unavailable` (the Dell, or 4 MacBook Airs when 3 are in stock). |
| Budget | Optional, non-negative and finite. `fitsBudget` is **inclusive** (total ≤ budget), with `remaining`, or `overBy` when it does not fit. ASUS INR 55,000 + Mouse INR 1,500 + Keyboard INR 3,500 = **INR 60,000**, which fits a 60,000 budget exactly with INR 0 remaining (tested). |
| Guards | Bundle totals count as store figures for the price guard, so "together INR 60,000" is accepted only when this tool returned it. A total the model adds up itself is rejected and the retry asks it to call `calculate_bundle`. |

---

## Requirements checklist

- [x] Starter catalogue copied verbatim and frozen; all prices in INR
- [x] Business functions designed and tested first: normalised exact lookup, inclusive `maxPrice`, RAM parsed from text with accessories handled, stock lookup; existing, unknown, zero-stock, price-equal-to-budget and unavailable-RAM cases
- [x] Three independent custom tools with `zod` schemas (optional fields with `.optional()`, non-negative finite budgets, whole-number RAM in a sane range); descriptions distinguish exact lookup, filtering and availability
- [x] Each tool tested on its own with `tool.invoke(...)`, with valid and invalid arguments
- [x] Category, budget and RAM filters applied in JavaScript; `maxPrice` is inclusive
- [x] Out-of-stock products returned with stock metadata and never presented as purchasable (prompt + stock guard)
- [x] TavilySearch created separately and registered with the custom tools in one agent; used for comparisons only, not routine store lookups
- [x] Store prices kept apart from external prices; only retrieved source links (URL guard); no exact like-for-like claim without matching identifiers (prompt)
- [x] Ambiguous product names produce candidates and a clarifying question
- [x] Multiple tool calls per question; only the final text returned; real tool executions logged in the terminal
- [x] `POST /shopping/chat` returns `{ response }`; `400` before any model call; generic `502`
- [x] **Bonus:** `calculate_bundle` with quantities, stock check and inclusive budget check
- [x] `.env.example`, README, demo script, Postman collection and `try:tools` script
- [x] Live run with screenshots and terminal logs showing tool execution

---

## Beyond the brief

These are our additions; the brief does not ask for them.

| Extra | What it does | Where |
| --- | --- | --- |
| Product aliases | `mac air` → MacBook Air, `asus` → ASUS Vivobook, `dell` → Dell Inspiron, `mouse` → Logitech Mouse, … as data, matched exactly in code; unrelated words stay not found | `productAliases.js`, `catalogue.js` |
| Stock guard | Every sentence naming an out-of-stock product must say so; one retry, then a code-written correction line | `stockGuard.js`, `createAdvisor.js` |
| Price guard | Every amount must be a store-tool figure or sit next to a retrieved link; one retry, then a code-written summary | `priceGuard.js`, `createAdvisor.js` |
| URL guard | Links Tavily did not return are removed; retrieved links are listed when the answer cites none (reused from assignment 03) | `urlGuard.js` |
| Search discipline | 2 web searches per request; a `[guard]` log line when the agent searched for a store-only question (log only, see why above) | `middleware.js`, `searchIntent.js` |
| Search failure disclosure | Fixed **Search status** notice when Tavily fails; `npm run start:search-fail` to demo it (reused from assignment 03) | `disclosures.js`, `package.json` |
| Ready-made text and flags | Tools return `"INR 55,000"` next to each number (Indian grouping) and explicit `inStock` / `purchasable` booleans plus an `availability` sentence | `storeTools.js`, `money.js` |
| Limits | 8 tool calls per request (shared across the retry), 6 model calls per run (12 per request), 60 s deadline with abort, 15 s per search | `limits.js`, `middleware.js` |
| Live trace | Per-request id; every model step, tool call and search with its input, outcome and timing; guard decisions; a summary line with correct singular/plural | `middleware.js`, `defineTool.js`, `logger.js` |
| Injection fencing | The question is fenced in tags that cannot be closed from inside; web results are declared untrusted | `shoppingPrompt.js` |
| Tools on their own | `npm run try:tools` calls every custom tool with exact, alias, ambiguous, unknown, filter, stock, bundle and invalid input, with no agent or key | `scripts/tryTools.js` |

<details>
<summary><b>What the 293 offline tests cover</b></summary>

<br/>

- **Business functions:** the catalogue is verbatim and frozen; `normaliseName`; `parseRamGB` (`"16GB"` → 16, missing or unreadable → `null`, never 0); exact names, every alias, no fuzzy matches (`air`, `mac`, `tablet`, `dell xps`), ambiguous category words with candidates, blank and over-long names, alias-table integrity; categories and their plurals; **inclusive `maxPrice`** (the Dell at exactly 60,000 is in, 59,999 leaves it out); RAM filter (16GB → ASUS and Dell; 32GB → none); accessories excluded by a RAM filter; sorting; invalid `maxPrice` / `minRamGB` values; stock for in-stock, out-of-stock, alias, unknown and ambiguous names; never mutating
- **Bundle (bonus):** ASUS + Mouse + Keyboard = **60,000 fits a 60,000 budget exactly**; over budget; quantities; aliases; quantity beyond stock flagged; out-of-stock product flagged; duplicates merged; unknown products listed; ambiguous names; invalid quantities, lines and budgets; budget 0
- **Tools:** names, descriptions that distinguish lookup / filter / availability / totals, every field (and nested field) described, no prices in the metadata; exact outputs of all four tools; alias, not-found and ambiguous results; `purchasable: false` for the Dell; `{ error }` results for business-rule violations; 15 `zod` rejections without running the callback; the exact execution log lines; the request id from the run context; read-only
- **Tavily:** request format and key header, short errors without the key or response body, timeout, network failure; fixed search options; external-only description; failures returned as `{ error }`
- **Guards:** amount extraction (currency marks, grouping, years, units, model numbers, percentages); store-backed vs linked external vs unbacked amounts per sentence, Markdown links, links in another sentence, invented links, model-added totals, digits inside URLs; sentence splitting (`Rs.`, list items, URLs); out-of-stock phrases; per-sentence stock disclosure, aliases as whole words, links ignored; the correction line; comparison-intent keywords; URL normalisation and removal
- **Evidence and fallbacks:** store results, failed and blocked searches, URL de-duplication, merged runs, final-text extraction; the code-written summary for every tool and outcome, which **always passes both guards**
- **Prompt:** every product and category listed; **no price, RAM value or stock level in the prompt**; evidence source per claim type; stock rules; no arithmetic; links in the same sentence; like-for-like caution; ambiguity; untrusted question and web results; INR; separate sections; fencing; the retry notice
- **Real agent wiring** (`createAgent` + real tools + middleware, scripted `fakeModel`, fake Tavily): the exact live trace for one lookup; the inclusive budget filter; the Dell out of stock; the 16GB recommendation; a comparison with a store lookup and a web search in parallel and fixed Tavily options; laptop + accessories with `calculate_bundle`; a general question with no tool; the bundle bonus; an alias; a search failure disclosed; a stock-guard retry; the 2-search budget; the 8-call budget; the model-call limit (`502`); invalid arguments; the catalogue never changes
- **HTTP layer:** `200` with only `response` and no tool data; trimmed, fenced question; injection kept inside the fence; content-part answers; direct answers; price guard (external with link, retry, summary, couldn't-verify, model-added total); stock guard (disclosed, retry, appended correction, no-tool answers, one retry for both problems); URL guard and listed sources; search failure and partial failure notices; the store-only search log; every `400` case with the agent never called; `413`; `502` when the agent throws, returns empty text, ends on a tool call or passes the deadline (abort signal checked), with no error details leaked; `404` JSON
- **Config and utils:** required variables (including the Tavily key), defaults, invalid values, keys never in error messages; deadline; logger alignment, ids, durations, argument formatting, `plural`

</details>
