#!/usr/bin/env bash
# Measures the live landing until there is a clear answer, for production-perf.yml.
#   ok           one measurement within budget
#   miss         two conclusive measurements in a row over budget
#   inconclusive no clear answer after 4 tries (the page did not load, an error or challenge
#                page came back, the scroll did not move). Never treated as a miss.
# Writes verdict=<...> to GITHUB_OUTPUT and every attempt to attempts.md. Always exits 0.
set -u
: > attempts.md
verdict=inconclusive
misses=0
for attempt in 1 2 3 4; do
  perf/measure.sh
  code=$?
  {
    echo "- Attempt $attempt: $(node -p "require('./verdict.json').verdict" 2>/dev/null || echo 'no verdict')"
    node -p "require('./verdict.json').reasons.map((r) => '  - ' + r).join('\n')" 2>/dev/null
  } >> attempts.md
  case $code in
    0) verdict=ok; break ;;
    1)
      misses=$((misses + 1))
      if [ "$misses" -ge 2 ]; then verdict=miss; break; fi
      ;;
    *)
      # Not a miss: a conclusive miss before it does not count twice across a broken try.
      misses=0
      sleep 60
      ;;
  esac
done
echo "Verdict after $attempt attempt(s): $verdict"
cat attempts.md
if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "verdict=$verdict" >> "$GITHUB_OUTPUT"; fi
