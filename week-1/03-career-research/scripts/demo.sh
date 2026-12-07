#!/usr/bin/env bash
# Sends the README test cases to a running server with curl, one at a time.
#
# Usage:
#   scripts/demo.sh          # run every case except 5
#   scripts/demo.sh 3        # run case 3 only
#   BASE_URL=http://localhost:4000 scripts/demo.sh
#
# Case 5 (search failure) needs the server started with an invalid Tavily key:
#   npm run start:search-fail     # same server, TAVILY_API_KEY overridden for this process only
#   scripts/demo.sh 5
#
# Cases 6, 8 and 9 are rejected by validation and never reach Gemini or Tavily.
# Each live case can take 10-30 seconds: the agent searches the web first.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3003}"
ENDPOINT="$BASE_URL/career/analyze"

send() {
  local title="$1" payload="$2"
  printf '\n\033[1m# %s\033[0m\n' "$title"
  printf "$ curl -s -X POST %s -H 'Content-Type: application/json' -d '%s'\n" "$ENDPOINT" "$payload"

  local response status
  response="$(curl -s --max-time 90 -w '\n%{http_code}' -X POST "$ENDPOINT" -H 'Content-Type: application/json' -d "$payload")"
  status="${response##*$'\n'}"
  printf 'HTTP %s\n' "$status"
  # Print the analysis as-is so the Markdown sections stay readable.
  printf '%s\n' "${response%$'\n'*}" | { command -v jq >/dev/null && jq -r '.response // .' || cat; }
}

run_case() {
  case "$1" in
    1) send "1. Frontend role, React skills" '{"targetRole":"Frontend Developer","currentSkills":["HTML","CSS","JavaScript","React"],"experienceLevel":"Fresher","location":"India"}' ;;
    2) send "2. Backend role, Node.js skills" '{"targetRole":"Backend Developer","currentSkills":["JavaScript","Node.js","Express","MongoDB"],"experienceLevel":"Fresher","location":"India"}' ;;
    3) send "3. AI Engineer, no AI skills" '{"targetRole":"AI Engineer","currentSkills":[],"experienceLevel":"Fresher","location":"India"}' ;;
    4) send "4. Different location (Germany)" '{"targetRole":"Backend Developer","currentSkills":["Java","Spring Boot","SQL"],"experienceLevel":"Junior","location":"Germany"}' ;;
    5) send "5. Search failure (server started with npm run start:search-fail)" '{"targetRole":"Backend Developer","currentSkills":["JavaScript","Node.js","Express","MongoDB"],"experienceLevel":"Fresher","location":"India"}' ;;
    6) send "6. Missing targetRole" '{"currentSkills":["JavaScript"],"experienceLevel":"Fresher","location":"India"}' ;;
    7) send "7. Bonus: weeksAvailable 8" '{"targetRole":"Full Stack Developer","currentSkills":["JavaScript","React","Node.js"],"experienceLevel":"Fresher","location":"India","weeksAvailable":8}' ;;
    8) send "8. Invalid weeksAvailable (0)" '{"targetRole":"Backend Developer","currentSkills":["Node.js"],"experienceLevel":"Fresher","location":"India","weeksAvailable":0}' ;;
    9) send "9. currentSkills is not an array" '{"targetRole":"Backend Developer","currentSkills":"JavaScript, Node.js","experienceLevel":"Fresher","location":"India"}' ;;
    *) echo "Unknown case: $1 (expected 1-9)" >&2; exit 1 ;;
  esac
}

if [[ $# -gt 0 ]]; then
  run_case "$1"
else
  for n in 1 2 3 4 6 7 8 9; do run_case "$n"; done
fi
