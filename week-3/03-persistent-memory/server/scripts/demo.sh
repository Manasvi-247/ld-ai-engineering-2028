#!/usr/bin/env bash
# Sends the README test cases to a running server with curl, one at a time.
# Watch the server terminal at the same time: its [db] lines show what was read from
# and written to MongoDB, and its [trace] line shows exactly what the model was given.
#
# Usage (from week-3/03-persistent-memory/server):
#   npm run seed                     # start from the two synthetic conversations (wipes both collections)
#   scripts/demo.sh                  # cases 1-8, 12 and 13 (server: npm start)
#   scripts/demo.sh 3                # one case
#   scripts/demo.sh counts           # document counts (npm run db:counts)
#   scripts/demo.sh 9                # after a restart: stop the server, npm start again, then run this
#   scripts/demo.sh 10               # provider failure: server started with npm run start:provider-fail
#   scripts/demo.sh 11               # database down: server started with npm run start:db-down
#   DEMO_PAUSE=5 scripts/demo.sh …   # wait 5 s before each model call (free-tier rate limits)
#   BASE_URL=http://localhost:9000 scripts/demo.sh
#
# Cases 3, 4, 6, 9, 10 and 13 depend on case 1: run the default set in order after a
# fresh seed. All data is synthetic. Conversation ids are not accounts: anyone who
# knows an id can read or delete that conversation.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8303}"
CHAT="$BASE_URL/api/tutor/chat"
SERVER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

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

# Counts come from MongoDB directly (server/.env), not from the API under test.
counts() {
  printf '$ npm run db:counts\n'
  (cd "$SERVER_DIR" && npm run --silent db:counts)
}

db_state() {
  curl -s --max-time 5 "$BASE_URL/api/tutor/health" | grep -oE '"db":"[a-z]+"' | sed -E 's/.*:"//; s/"//' || true
}

# Stops with a clear message when the server's database state doesn't match the case.
require_db() {
  local wanted="$1" actual
  actual="$(db_state)"
  if [[ -z "$actual" ]]; then
    echo "No server at $BASE_URL. Start it first (see the usage at the top of this script)." >&2
    exit 1
  fi
  if [[ "$actual" != "$wanted" ]]; then
    if [[ "$wanted" == "down" ]]; then
      echo "The server's database is up; this case needs: npm run start:db-down" >&2
    else
      echo "The server's database is down; this case needs: npm start (or npm run start:provider-fail)" >&2
    fi
    exit 1
  fi
}

ASK='Which language do I prefer?'

run_case() {
  case "$1" in
    1) title "1. Fresh id demo-a, first turn (expected: 200; [db] new conversation · messages now 2)"
       require_db up
       chat demo-a "I am a beginner. My preferred language is JavaScript." ;;
    2) title "2. Document counts (expected: demo-a with 2 messages, plus the seeded conversations)"
       counts ;;
    3) title "3. Same id demo-a, second turn (expected: JavaScript; [db] existing conversation · messages now 4 · title kept)"
       require_db up
       chat demo-a "$ASK"
       counts ;;
    4) title "4. Different id demo-b (expected: doesn't know; [trace] has no demo-a messages)"
       require_db up
       chat demo-b "$ASK" ;;
    5) title "5. List conversations (expected: titles = first prompts, most recently updated first)"
       request GET "$BASE_URL/api/conversations" ;;
    6) title "6. Read demo-a (expected: 4 messages, oldest first)"
       request GET "$BASE_URL/api/conversations/demo-a/messages" ;;
    7) title "7. Read an unknown id (expected: 404)"
       request GET "$BASE_URL/api/conversations/never-used-id/messages" ;;
    8) title "8. Read an invalid id (expected: 400, no database read)"
       request GET "$BASE_URL/api/conversations/bad.id/messages" ;;
    9) title "9. After a restart: reuse demo-a (expected: JavaScript, from the history stored in MongoDB)"
       note "Stop the server, npm start again, then run this case. The [db] line reads 4 messages."
       require_db up
       chat demo-a "$ASK" ;;
    10) title "10. Provider failure (server: npm run start:provider-fail)"
        note "Expected: 502 and the same counts before and after: nothing written."
        require_db up
        counts
        chat demo-a "Explain closures with a small example."
        counts ;;
    11) title "11. Database down (server: npm run start:db-down)"
        note "Expected: health 503; chat 500 with no model call; list and read 500. No false success."
        require_db down
        request GET "$BASE_URL/api/tutor/health"
        chat demo-a "$ASK"
        request GET "$BASE_URL/api/conversations"
        request GET "$BASE_URL/api/conversations/demo-a/messages" ;;
    12) title "12. Invalid chat input (expected: 400 before any database or model call)"
        request POST "$CHAT" '{"prompt":"Which language do I prefer?"}'
        request POST "$CHAT" '{"conversationId":"demo-a","prompt":"   "}' ;;
    13) title "13. Delete demo-b (expected: 204, then reading it is 404)"
        request DELETE "$BASE_URL/api/tutor/conversations/demo-b"
        request GET "$BASE_URL/api/conversations/demo-b/messages" ;;
    counts) title "Document counts"
            counts ;;
    *) echo "Unknown case: $1 (expected 1-13 or 'counts')" >&2; exit 1 ;;
  esac
}

if [[ $# -eq 0 ]]; then
  for n in 1 2 3 4 5 6 7 8 12 13; do run_case "$n"; done
else
  run_case "$1"
fi
