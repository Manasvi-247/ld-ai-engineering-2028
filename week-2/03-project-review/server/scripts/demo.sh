#!/usr/bin/env bash
# Sends the API-level test cases to a running server with curl, one at a time, so the
# status codes can be checked without the UI. All data is synthetic.
#
# Usage (server running: npm start):
#   scripts/demo.sh approve-twice   # approve the already-approved review again → 409
#   scripts/demo.sh missing         # unknown submission / rubric → 404, nothing written
#   scripts/demo.sh bad-input       # malformed id, blank text, empty criteria → 400
#   scripts/demo.sh counts          # documents in MongoDB (rubrics, submissions, reviews)
#   BASE_URL=http://localhost:9000 scripts/demo.sh missing

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8003}"
API="$BASE_URL/api"
# A well-formed ObjectId that no document uses.
MISSING_ID="000000000000000000000000"

title() {
  printf '\n\033[1m# %s\033[0m\n' "$1"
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
  printf '%s\n' "${response%$'\n'*}" | { command -v jq >/dev/null && jq -c . || cat; }
}

# Prints the id of the first approved review it finds, or nothing.
approved_review_id() {
  local sub
  for sub in $(curl -s "$API/submissions?status=reviewed" | grep -oE '"_id":"[a-f0-9]{24}","rubric"' | grep -oE '[a-f0-9]{24}'); do
    curl -s "$API/submissions/$sub/reviews" | grep -oE '"_id":"[a-f0-9]{24}"[^}]*"status":"approved"' | grep -oE '[a-f0-9]{24}' | head -1
  done | head -1
}

first_rubric_id() {
  curl -s "$API/rubrics" | grep -oE '"_id":"[a-f0-9]{24}"' | head -1 | grep -oE '[a-f0-9]{24}'
}

case "${1:-}" in
  approve-twice)
    id="$(approved_review_id)"
    [[ -n "$id" ]] || { echo "No approved review yet: approve one in the UI first." >&2; exit 1; }
    title "Approve an already-approved review again (expected: 409, final feedback unchanged)"
    request PATCH "$API/reviews/$id/approve" '{"finalFeedback":"A second approval attempt that must be rejected."}'
    ;;
  missing)
    title "Reviews for a submission that doesn't exist (expected: 404, no model call)"
    request POST "$API/submissions/$MISSING_ID/reviews"
    title "Submission for a rubric that doesn't exist (expected: 404, nothing saved)"
    request POST "$API/submissions" "{\"rubricId\":\"$MISSING_ID\",\"projectName\":\"Ghost Project\",\"summary\":\"A summary long enough to pass validation.\"}"
    title "Approve a review that doesn't exist (expected: 404)"
    request PATCH "$API/reviews/$MISSING_ID/approve" '{"finalFeedback":"Feedback for a review that is not there."}'
    ;;
  bad-input)
    title "Malformed submission id (expected: 400)"
    request POST "$API/submissions/not-an-id/reviews"
    title "Blank summary (expected: 400)"
    request POST "$API/submissions" "{\"rubricId\":\"$(first_rubric_id)\",\"projectName\":\"Blank Summary\",\"summary\":\"   \"}"
    title "Rubric without criteria (expected: 400)"
    request POST "$API/rubrics" '{"title":"Empty rubric","assignmentInstructions":"Instructions that are long enough to pass.","criteria":[]}'
    ;;
  counts)
    title "Documents in MongoDB (database from MONGO_URI, never printed)"
    npm run -s db:counts
    ;;
  *)
    echo "Usage: scripts/demo.sh approve-twice | missing | bad-input | counts" >&2
    exit 1
    ;;
esac
