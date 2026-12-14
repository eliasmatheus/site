# eliasmatheus.com.br

Personal site of Elias Matheus. A scroll journey from civil engineering to frontend, full stack and AI engineering, told through small interactive scenes: a camera you expose by hand, a footing you size against real soil data, the first lines of HTML written in 2020.

Work in progress. The prototype lives in `reference/`; the build plan is in `docs/plano.md`.

## Stack

Astro (static), React islands, strict TypeScript, three.js loaded on demand. Vitest for pure logic, Playwright (Chromium and WebKit, 1440 x 900 and 390 x 844) for flows. While the journey is being explored, only the core unit tests run by default; the scene tests and E2E are parked (they run with the `slow` label or a manual CI run).

## Scripts

| Command                | What it does                                         |
| ---------------------- | ---------------------------------------------------- |
| `npm run dev`          | Dev server at http://localhost:4321                  |
| `npm run build`        | Static build into `dist/`                            |
| `npm run check`        | `astro check` (types), ESLint and Prettier check     |
| `npm test`             | Core unit tests: models, engine, perf rules (Vitest) |
| `npm run test:journey` | Scene unit tests (parked, Vitest)                    |
| `npm run test:all`     | Every unit test                                      |
| `npm run test:e2e`     | Builds, serves and runs Playwright (parked)          |
| `npm run format`       | Formats everything with Prettier                     |

Node 22 (see `.nvmrc`; Vercel builds with 22.x). First e2e run: `npx playwright install chromium webkit`.
