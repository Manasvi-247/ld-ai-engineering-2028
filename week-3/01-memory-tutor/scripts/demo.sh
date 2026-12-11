#!/usr/bin/env bash
# Sends the README test cases to a running server with curl, one at a time.
# Watch the server terminal at the same time: its [trace] line shows exactly
# which messages each request sent to the model.
#
# Usage:
#   scripts/demo.sh                  # cases 1-11, server started with MEMORY_MODE=map (npm start)
#   scripts/demo.sh 6                # one case (here: simplify the previous example)
#   scripts/demo.sh 12               # model failure: server started with npm run start:provider-fail
#   scripts/demo.sh 13               # after a restart: stop the server, npm start again, then run this
#   scripts/demo.sh stage stateless  # stage comparison: same two turns, server started with MEMORY_MODE=stateless
#   scripts/demo.sh stage array      #   ... MEMORY_MODE=array npm start
#   scripts/demo.sh stage map        #   ... MEMORY_MODE=map npm start
#   scripts/demo.sh leak             # shared-array leak: server started with MEMORY_MODE=array (try map to compare)
#   scripts/demo.sh tokens           # token usage + summary: HISTORY_WINDOW_MESSAGES=4 SUMMARY_MIN_BATCH=2 npm start
#   DEMO_PAUSE=5 scripts/demo.sh …   # wait 5 s before each model call (free-tier rate limits)
#   BASE_URL=http://localhost:9000 scripts/demo.sh
#
# Cases 2, 4, 6, 8 and 9 depend on earlier cases: run 1-11 in order on a fresh
# server. All data is synthetic.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8301}"
CHAT="$BASE_URL/api/tutor/chat"

print_body() {
  # Pretty-print the JSON body when jq is available.
  if [[ -n "$1" ]]; then printf '%s\n' "$1" | { command -v jq >/dev/null && jq . || cat; }; fi
}

request() {
  local method="$1" url="$2" payload="${3:-}"
  local response status
  if [[ -n "$payload" ]]; then
    printf "$ curl -s -X %s %s -H 'Content-Type: application/json' -d '%s'\n" "$method" "$url" "$payload"
    response="$(curl -s --max-time 60 -w '\n%{http_code}' -X "$method" "$url" -H 'Content-Type: application/json' -d "$payload")"
  else
    printf '$ curl -s -X %s %s\n' "$method" "$url"
    response="$(curl -s --max-time 60 -w '\n%{http_code}' -X "$method" "$url")"
  fi
  status="${response##*$'\n'}"
  printf 'HTTP %s\n' "$status"
  print_body "${response%$'\n'*}"
}

title() {
  printf '\n\033[1m# %s\033[0m\n' "$1"
}

note() {
  printf '\033[2m%s\033[0m\n' "$1"
}

# chat <conversationId> <prompt>
# Free-tier Gemini keys are rate limited per minute; DEMO_PAUSE=5 waits 5 s before each
# model call so a long demo doesn't hit the limit (0 = no pause).
DEMO_PAUSE="${DEMO_PAUSE:-0}"

chat() {
  if [[ "$DEMO_PAUSE" != "0" ]]; then sleep "$DEMO_PAUSE"; fi
  request POST "$CHAT" "{\"conversationId\":\"$1\",\"prompt\":\"$2\"}"
}

clear_conversation() {
  request DELETE "$BASE_URL/api/tutor/conversations/$1"
}

health_field() {
  curl -s --max-time 5 "$BASE_URL/api/tutor/health" | grep -oE "\"$1\":\"?[a-z0-9]+" | sed -E 's/.*:"?//' || true
}

server_mode() {
  health_field memoryMode
}

# Stops with a clear message when the server runs a different stage than the case needs.
require_mode() {
  local wanted="$1" actual
  actual="$(server_mode)"
  if [[ -z "$actual" ]]; then
    echo "No server at $BASE_URL. Start it first (see the usage at the top of this script)." >&2
    exit 1
  fi
  if [[ "$actual" != "$wanted" ]]; then
    echo "The server runs MEMORY_MODE=$actual; this case needs MEMORY_MODE=$wanted." >&2
    echo "Stop it and start it again with: MEMORY_MODE=$wanted npm start" >&2
    exit 1
  fi
}

ASK='Which language do I prefer?'

run_case() {
  case "$1" in
    1) title "1. Chat A: state a preference (JavaScript)"
       chat chat-a "I am a beginner. My preferred language is JavaScript." ;;
    2) title "2. Chat A: which language? (expected: JavaScript)"
       chat chat-a "$ASK" ;;
    3) title "3. Chat B: state a preference (Python)"
       chat chat-b "I am a beginner. My preferred language is Python." ;;
    4) title "4. Chat B: which language? (expected: Python, nothing from A)"
       chat chat-b "$ASK" ;;
    5) title "5. Chat A: ask for an example"
       chat chat-a "Explain closures with a small example." ;;
    6) title "6. Chat A: simplify the previous example (uses the previous assistant message)"
       chat chat-a "Simplify the previous example." ;;
    7) title "7. Clear chat A (expected: 204)"
       clear_conversation chat-a ;;
    8) title "8. Chat A after clearing: which language? (expected: empty history, doesn't know)"
       chat chat-a "$ASK" ;;
    9) title "9. Chat B after clearing A: which language? (expected: still Python)"
       chat chat-b "$ASK" ;;
    10) title "10. Missing conversationId (expected: 400)"
        request POST "$CHAT" '{"prompt":"Which language do I prefer?"}' ;;
    11) title "11. Empty prompt (expected: 400)"
        request POST "$CHAT" '{"conversationId":"chat-a","prompt":"   "}' ;;
    12) title "12. Model failure (server: npm run start:provider-fail)"
        note "Two failed turns on the same id. The second [trace] line still shows only [system] | [user*]:"
        note "the first prompt was never stored, so history is unchanged and nothing is duplicated."
        chat chat-fail "My preferred language is JavaScript."
        chat chat-fail "$ASK" ;;
    13) title "13. After a restart (stop the server, npm start, then run this case)"
        note "Expected: both [trace] lines show 2 messages; neither chat remembers its language."
        chat chat-a "$ASK"
        chat chat-b "$ASK" ;;
    *) echo "Unknown case: $1 (expected 1-13, 'stage <mode>', 'leak' or 'tokens')" >&2; exit 1 ;;
  esac
}

run_stage() {
  local mode="$1"
  case "$mode" in stateless | array | map) ;; *) echo "Usage: scripts/demo.sh stage stateless|array|map" >&2; exit 1 ;; esac
  require_mode "$mode"
  local id="stage-$mode"
  title "Stage comparison · MEMORY_MODE=$mode"
  case "$mode" in
    stateless) note "Expected: turn 2 reaches the model as 2 messages and the tutor can't know the language." ;;
    array) note "Expected: turn 2 reaches the model as 4 messages, or more if other chats ran first: they all share one array." ;;
    map) note "Expected: turn 2 reaches the model as 4 messages from this conversation's own history." ;;
  esac
  title "Turn 1 · $id"
  chat "$id" "My preferred language is JavaScript."
  title "Turn 2 · $id"
  chat "$id" "$ASK"
}

run_leak() {
  local mode
  mode="$(server_mode)"
  [[ -n "$mode" ]] || { echo "No server at $BASE_URL." >&2; exit 1; }
  title "Shared-array leak · server MEMORY_MODE=$mode"
  if [[ "$mode" == "array" ]]; then
    note "Expected: chat leak-b has never been told anything, yet its [trace] line contains leak-a's message."
  else
    note "Expected (MEMORY_MODE=$mode): chat leak-b does not know. Restart with MEMORY_MODE=array to see the leak."
  fi
  title "Chat leak-a: synthetic personal detail"
  chat leak-a "My name is Misha and I am learning Rust for a robotics club."
  title "Chat leak-b: a different conversation asks about it"
  chat leak-b "What is my name and which language am I learning?"
}

TOKENS_WINDOW=4
TOKENS_BATCH=2

run_tokens() {
  require_mode map
  local window summary batch
  window="$(health_field historyWindowMessages)"
  summary="$(health_field summaryEnabled)"
  batch="$(health_field summaryMinBatch)"
  if [[ "$window" != "$TOKENS_WINDOW" || "$summary" != "true" || "$batch" != "$TOKENS_BATCH" ]]; then
    echo "This demo needs a window of $TOKENS_WINDOW messages and the summary on, in batches of $TOKENS_BATCH" >&2
    echo "(server reports window ${window:-?}, summary ${summary:-?}, batch ${batch:-?}), so both show within a few turns." >&2
    echo "Stop it and start it again with: HISTORY_WINDOW_MESSAGES=$TOKENS_WINDOW SUMMARY_MIN_BATCH=$TOKENS_BATCH npm start" >&2
    exit 1
  fi
  # A fresh id per run, so earlier runs never add to this conversation's history.
  local id="tokens-$(date +%s)"
  title "Token usage · $id · window $TOKENS_WINDOW · summary in batches of $TOKENS_BATCH"
  note "Watch the server: from turn 4 a [memory] line summarises the oldest turns, the [trace] line shows"
  note "[summary] \"…\" instead of those messages, and 'in' on the [tokens] line stays roughly flat."
  note "Turn 7 asks about turn 1, which has left the window: expect it to be recalled from the summary."
  local prompts=(
    "I am a beginner. My preferred language is JavaScript."
    "What is an array? One short example."
    "How do I add an item to the end of it?"
    "How do I loop over it?"
    "What does map do?"
    "What does filter do?"
    "Which language did I say I prefer, and what is my level?"
  )
  local turn=1
  for prompt in "${prompts[@]}"; do
    title "Turn $turn"
    chat "$id" "$prompt"
    turn=$((turn + 1))
  done
}

if [[ $# -eq 0 ]]; then
  require_mode map
  for n in 1 2 3 4 5 6 7 8 9 10 11; do run_case "$n"; done
elif [[ "$1" == "stage" ]]; then
  run_stage "${2:-}"
elif [[ "$1" == "leak" ]]; then
  run_leak
elif [[ "$1" == "tokens" ]]; then
  run_tokens
else
  run_case "$1"
fi
