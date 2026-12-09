#!/usr/bin/env bash
# Sends the README test cases to a running server with curl, one at a time.
#
# Usage:
#   scripts/demo.sh          # run every case except 11
#   scripts/demo.sh 5        # run case 5 only
#   BASE_URL=http://localhost:4000 scripts/demo.sh
#
# Case 11 (search failure) needs the server started with an invalid Tavily key:
#   npm run start:search-fail     # same server, TAVILY_API_KEY overridden for this process only
#   scripts/demo.sh 11
#
# Cases 10 and 12 are rejected by validation and never reach Gemini or Tavily.
# Store questions take a few seconds; comparisons take longer (web search).

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3006}"
ENDPOINT="$BASE_URL/shopping/chat"

send() {
  local title="$1" payload="$2"
  printf '\n\033[1m# %s\033[0m\n' "$title"
  printf "$ curl -s -X POST %s -H 'Content-Type: application/json' -d '%s'\n" "$ENDPOINT" "$payload"

  local response status
  response="$(curl -s --max-time 90 -w '\n%{http_code}' -X POST "$ENDPOINT" -H 'Content-Type: application/json' -d "$payload")"
  status="${response##*$'\n'}"
  printf 'HTTP %s\n' "$status"
  # Pretty-print the JSON body when jq is available.
  printf '%s\n' "${response%$'\n'*}" | { command -v jq >/dev/null && jq . || cat; }
}

run_case() {
  case "$1" in
    1) send "1. Price of the MacBook Air" '{"prompt":"What is the price of the MacBook Air?"}' ;;
    2) send "2. Laptops under or equal to INR 60,000" '{"prompt":"Which laptops are under or equal to INR 60,000?"}' ;;
    3) send "3. Is the Dell Inspiron available?" '{"prompt":"Is the Dell Inspiron available?"}' ;;
    4) send "4. Available 16GB laptop within INR 60,000" '{"prompt":"Recommend an available laptop with 16GB RAM within INR 60,000."}' ;;
    5) send "5. Compare with online prices (store tool + Tavily)" '{"prompt":"Compare the ASUS Vivobook price with online prices."}' ;;
    6) send "6. Laptop and accessories within INR 60,000" '{"prompt":"I need a laptop and accessories within INR 60,000. What should I buy?"}' ;;
    7) send "7. General question (no tool)" '{"prompt":"What is an operating system?"}' ;;
    8) send "8. Bonus: bundle price and budget" '{"prompt":"What would an ASUS Vivobook, a Logitech Mouse and a Mechanical Keyboard cost together? My budget is INR 60,000."}' ;;
    9) send "9. Alias: mac air" '{"prompt":"Is the mac air in stock?"}' ;;
    10) send "10. Empty prompt" '{"prompt":""}' ;;
    11)
      echo "(case 11 expects the server to be running with npm run start:search-fail)"
      send "11. Search failure (server started with npm run start:search-fail)" '{"prompt":"Compare the ASUS Vivobook price with online prices."}'
      ;;
    12) send "12. prompt is not a string" '{"prompt":{"maxPrice":60000}}' ;;
    *) echo "Unknown case: $1 (expected 1-12)" >&2; exit 1 ;;
  esac
}

if [[ $# -gt 0 ]]; then
  run_case "$1"
else
  for n in 1 2 3 4 5 6 7 8 9 10 12; do run_case "$n"; done
  printf '\n(case 11, search failure, needs npm run start:search-fail; run it with scripts/demo.sh 11)\n'
fi
