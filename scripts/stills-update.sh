#!/usr/bin/env bash
# Makes the saved pictures of tests/e2e/stills.spec.ts again, in the Playwright Docker image the
# CI's stills job runs in (same fonts, same rasterizer). Run it after a change to a still on
# purpose, then look at the new pictures before committing them. With --check it only holds the
# stills against the saved pictures, as the CI does. Needs Docker.
#
# The container keeps its own node_modules (a Docker volume), so the Mac's are left alone.
set -euo pipefail
cd "$(dirname "$0")/.."
update=--update-snapshots
[ "${1:-}" = --check ] && update=
version=$(node -p "require('@playwright/test/package.json').version")
docker run --rm --ipc=host \
  -v "$PWD":/work -v site-stills-node-modules:/work/node_modules -w /work \
  "mcr.microsoft.com/playwright:v${version}-noble" \
  bash -c 'npm ci --no-audit --no-fund --loglevel=error &&
    TEST_HOOKS=1 npx astro build --outDir dist-e2e &&
    rm -rf dist && cp -r dist-e2e dist &&
    E2E_PREBUILT=1 npx playwright test --grep @stills \
      --project=chromium-desktop --project=chromium-mobile $0' "$update"
