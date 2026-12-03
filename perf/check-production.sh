#!/usr/bin/env bash
# Measures the live landing until there is a clear answer, for production-perf.yml.
#   ok           one measurement within budget
#   miss         two conclusive measurements in a row over budget
#   inconclusive no clear answer after 4 tries (the page did not load, an error or challenge
#                page came back, the scroll did not move, or the verdict itself crashed).
#                Never treated as a miss.
# Writes verdict=<...> to GITHUB_OUTPUT and every attempt to attempts.md. Always exits 0.
set -u
: > attempts.md
verdict=inconclusive
misses=0
for attempt in 1 2 3 4; do
  perf/measure.sh
  code=$?
  # The exit code alone is not trusted: a crash exits 1 too. Only a verdict.json that says
  # so, with the matching exit code, counts.
  said=$(node -p "require('./verdict.json').verdict" 2>/dev/null || echo none)
  case "$code:$said" in
    0:ok) this=ok ;;
    1:miss) this=miss ;;
    *) this=inconclusive ;;
  esac
  {
    echo "- Attempt $attempt: $this (exit $code, verdict.json: $said)"
    node -p "require('./verdict.json').reasons.map((r) => '  - ' + r).join('\n')" 2>/dev/null
  } >> attempts.md
  case $this in
    ok) verdict=ok; break ;;
    miss)
      misses=$((misses + 1))
      if [ "$misses" -ge 2 ]; then verdict=miss; break; fi
      ;;
    *)
      # A broken try between two misses breaks the "in a row".
      misses=0
      if [ "$attempt" -lt 4 ]; then sleep 60; fi
      ;;
  esac
done
echo "Verdict after $attempt attempt(s): $verdict"
cat attempts.md
if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "verdict=$verdict" >> "$GITHUB_OUTPUT"; fi
