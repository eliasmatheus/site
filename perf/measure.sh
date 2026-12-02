#!/usr/bin/env bash
# Measures the pages in perf/budgets.json: Lighthouse mobile (median of `runs`), then the
# landing's scroll smoothness. Both always run; exits 1 if either misses a budget.
# Without PERF_BASE_URL it measures dist/ (run `npm run build` first); with it, a live site.
set -u
cfg=perf/lighthouserc.cjs
rm -rf .lighthouseci scroll.json
status=0
# Reports are written before the assertions, so the summary has numbers even on a miss.
{ npx lhci collect --config=$cfg && npx lhci upload --config=$cfg; } || status=1
npx lhci assert --config=$cfg || status=1
node perf/scroll.ts ${PERF_BASE_URL:+--url "$PERF_BASE_URL/"} --json scroll.json || status=1
exit $status
