#!/usr/bin/env bash

SCRIPT_PATH="$( cd "$(dirname "$0")" >/dev/null 2>&1 ; pwd -P )"
SHACL_TEST_PATH="$(npm root)/@lindas/shacl-test"
profile=$1
shift
FAILED=0
testsRun=0
filter=''
approvalsFlags=''
debug=false

while [ $# -gt 0 ]; do
  case "$1" in
    --approve) approvalsFlags='--approve' ;;
    --filter=*) filter="${1#*=}" ;;
    --debug) debug=true ;;
    *) echo "Invalid argument: $1"; exit 1 ;;
  esac
  shift
done

if [ ! -f "validation/$profile.ttl" ]; then
  echo "Unknown validation profile: $profile"
  exit 1
fi

for file in "test/$profile"/valid*.ttl "test/$profile"/invalid*.ttl; do
  [ -f "$file" ] || continue
  name=$(basename "$file")
  if [ -n "$filter" ] && ! echo "$file" | grep -iq "$filter"; then
    echo "ℹ️SKIP - $file"
    continue
  fi
  testsRun=$((testsRun + 1))
  if [ "$debug" = true ]; then
    echo "🐞 npx lindas-barnard59 cube check-metadata --profile validation/$profile.ttl < $file"
  fi

  case "$name" in
    valid*)
      npx lindas-barnard59 cube check-metadata --profile "validation/$profile.ttl" < "$file" > "$file.log" 2>&1
      success=$?
      ;;
    invalid*)
      report=$(npx lindas-barnard59 cube check-metadata --profile "validation/$profile.ttl" < "$file" 2> "$file.log" | node "$SHACL_TEST_PATH/pretty-print.js" --prefixes schema cube=https://cube.link/)
      echo "$report" | node "$SCRIPT_PATH/compare-rdf.js" "$file.approved.txt" $approvalsFlags
      success=$?
      ;;
  esac

  if [ "$success" -ne 0 ]; then
    shapes=$(node "$SHACL_TEST_PATH/load-graph.js" "validation/$profile.ttl" | node "$SHACL_TEST_PATH/pretty-print.js" --prefixes schema cube=https://cube.link/)
    bash "$SHACL_TEST_PATH/report-failure.sh" "$file" "$shapes" "$(cat "$file")" "check results"
    FAILED=$((FAILED + 1))
  else
    echo "✅ PASS - $file"
  fi
done

if [ "$testsRun" -eq 0 ]; then
  echo "No test cases found"
  exit 255
fi
echo "🏁 Tests cases run: $testsRun"
if [ "$FAILED" -ne 0 ]; then
  echo "❌ Failed $FAILED tests"
fi
exit "$FAILED"
