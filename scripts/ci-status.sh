#!/usr/bin/env bash
# Status script: read the run list and gate lines from the runs themselves before any report.
# Usage: scripts/ci-status.sh [run_id]
set -euo pipefail
R=heavenfort77-cpu/mu-jin
GH="env -u GH_TOKEN gh"
if [ $# -eq 0 ]; then
  $GH api "repos/$R/actions/runs?per_page=5" --jq '.workflow_runs[] | "\(.run_number) id=\(.id) \(.status)/\(.conclusion // "-") \(.head_sha[0:7]) \(.display_title)"'
  exit 0
fi
$GH api "repos/$R/actions/runs/$1/jobs" --jq '.jobs[] | "\(.id) \(.name) \(.status)/\(.conclusion // "-")"' | while read -r id name rest; do
  echo "== $name $rest"
  $GH api "repos/$R/actions/jobs/$id/logs" 2>/dev/null | sed -E 's/^[0-9T:.Z-]+ //' | grep -E '^(HOTCHECK|SINGLEFILE|SECRETSCAN|TYPECHECK|PERFRUN|PERFPOOL|GATE)|Tests +[0-9]|Test Files|[0-9]+ (passed|failed|flaky)|✘|Error:|##\[error\]' | head -60 || true
done
