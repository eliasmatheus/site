#!/usr/bin/env bash
# Measures the pages in perf/budgets.json: Lighthouse mobile (median of `runs`), then the
# landing's scroll smoothness, then perf/verdict.ts decides.
# Exit: 0 within budget, 1 over budget, 2 inconclusive (the page did not load, an error or
# bot-challenge page came back, the scroll did not move). Only 1 is a real miss.
# Without PERF_BASE_URL it measures dist/ (run `npm run build` first); with it, a live site.
set -u
cfg=perf/lighthouserc.cjs
rm -rf .lighthouseci scroll.json verdict.json
# The exit codes are ignored here: verdict.ts reads what each step wrote and decides.
# Reports are written before the assertions, so the summary has numbers even on a miss.
npx lhci collect --config=$cfg && npx lhci upload --config=$cfg
npx lhci assert --config=$cfg
node perf/scroll.ts ${PERF_BASE_URL:+--url "$PERF_BASE_URL/"} --json scroll.json
node perf/verdict.ts
