#!/usr/bin/env bash
# Sends the README test cases to a running server with curl, one at a time.
#
# Usage:
#   scripts/demo.sh          # run every case
#   scripts/demo.sh 4        # run case 4 only
#   BASE_URL=http://localhost:4000 scripts/demo.sh
#
# Case 10 is rejected by validation and never reaches Gemini. Case 12 never
# reaches Gemini either: it confirms the expense proposed in case 11, using the
# confirmation id saved in .demo-confirmation-id (git-ignored). Run 11, 12 and
# 13 in order against the same server; restart the server to reset the data.
# Each live case usually takes a few seconds: the agent calls its tools first.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3005}"
ENDPOINT="$BASE_URL/expenses/chat"
ID_FILE="$(cd "$(dirname "$0")/.." && pwd)/.demo-confirmation-id"

send() {
  local title="$1" payload="$2"
  printf '\n\033[1m# %s\033[0m\n' "$title"
  printf "$ curl -s -X POST %s -H 'Content-Type: application/json' -d '%s'\n" "$ENDPOINT" "$payload"

  local response status
  response="$(curl -s --max-time 60 -w '\n%{http_code}' -X POST "$ENDPOINT" -H 'Content-Type: application/json' -d "$payload")"
  status="${response##*$'\n'}"
  BODY="${response%$'\n'*}"
  printf 'HTTP %s\n' "$status"
  # Pretty-print the JSON body when jq is available.
  printf '%s\n' "$BODY" | { command -v jq >/dev/null && jq . || cat; }
}

# Saves the confirmation id from the last response, if it contains one.
save_confirmation_id() {
  local id
  id="$(printf '%s' "$BODY" | grep -oE 'exp_[0-9a-f]{8}' | tail -n 1 || true)"
  if [[ -n "$id" ]]; then
    printf '%s\n' "$id" > "$ID_FILE"
    printf '(saved confirmation id %s for case 12)\n' "$id"
  fi
}

confirm_saved_expense() {
  if [[ ! -s "$ID_FILE" ]]; then
    echo "No confirmation id saved. Run case 11 first." >&2
    exit 1
  fi
  send "12. Bonus: confirm the pending expense" "{\"confirmExpense\":\"$(cat "$ID_FILE")\"}"
}

run_case() {
  case "$1" in
    1) send "1. Total spent" '{"prompt":"How much have I spent in total?"}' ;;
    2) send "2. Food" '{"prompt":"How much did I spend on food?"}' ;;
    3) send "3. Highest category" '{"prompt":"Which category is highest?"}' ;;
    4) send "4. Budget remaining" '{"prompt":"How much budget remains?"}' ;;
    5) send "5. Another INR 8,000" '{"prompt":"Can I spend another INR 8,000 this month?"}' ;;
    6) send "6. Reduce expenses" '{"prompt":"How can I reduce my expenses?"}' ;;
    7) send "7. Rent (not a recorded category)" '{"prompt":"How much did I spend on rent?"}' ;;
    8) send "8. Highest category and budget left (two tools)" '{"prompt":"Where am I spending the most money and how much budget is left?"}' ;;
    9) send "9. Alias: groceries" '{"prompt":"How much went on groceries?"}' ;;
    10) send "10. Empty prompt" '{"prompt":""}' ;;
    11) rm -f "$ID_FILE"; send "11. Bonus: propose an expense" '{"prompt":"Add an expense of INR 500 for food"}'; save_confirmation_id ;;
    12) confirm_saved_expense ;;
    13) send "13. Bonus: total after the confirmed expense" '{"prompt":"How much have I spent in total now?"}' ;;
    *) echo "Unknown case: $1 (expected 1-13)" >&2; exit 1 ;;
  esac
}

if [[ $# -gt 0 ]]; then
  run_case "$1"
else
  for n in 1 2 3 4 5 6 7 8 9 10 11 12 13; do run_case "$n"; done
fi
