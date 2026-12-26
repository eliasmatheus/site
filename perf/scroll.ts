// The home's flight, as a warning (decided by Elias on 25/12/2026, when the trip became the
// home): a phone-sized Chromium, the trip entered muted, the CPU slowed down, then a fixed flight
// from the first frame through the church and the doors. It never blocks: only Lighthouse does
// (perf/budgets.json). Frame times depend on the GPU, and the CI runner has none, so the numbers
// are reported and a slow flight is a warning in the summary, not a miss.
//
// It still checks that the page is the home: if the trip never starts (an error or bot-challenge
// page), it writes an error and the measurement is inconclusive (perf/verdict-rules.ts), as the
// old landing's missing #door was.
//
// The flight's clock moves 1/60 s per frame whatever the frame took, so every run draws the same
// frames, with or without a GPU. Each frame records its time and the JavaScript run in its
// requestAnimationFrame callbacks.
//
//   node perf/scroll.ts                     serves dist/ (run `npm run build` first)
//   node perf/scroll.ts --url https://...   measures a live site
//   node perf/scroll.ts --json out.json     also writes the numbers (scroll.json)
//   PERF_DEBUG=1 node perf/scroll.ts        prints every frame time
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium, type Browser } from '@playwright/test';
import budgets from './budgets.json' with { type: 'json' };
import { frameStats, median, vsyncHistogram, type FrameStats } from './stats.ts';

const budget = budgets.pages.landing.scroll;

/** Where the measured flight ends (0 to 1 of the trip), and in how many frames. */
const FLIGHT_TO = 0.3;
const FLIGHT_FRAMES = 120;
/** Runs of the flight: few, it is a warning and each run takes about a minute without a GPU. */
const FLIGHT_RUNS = 3;

interface Run extends FrameStats {
  /** How far the flight went (0 to 1 of the trip). */
  flew: number;
  /** JavaScript in the frame's requestAnimationFrame callbacks, p95 (ms). */
  p95ScriptMs: number;
  vsyncs: Record<string, number>;
}

/** Serves dist/ with `astro preview`, like the E2E suite. */
async function serveDist(port: number): Promise<{ url: string; close: () => Promise<void> }> {
  const { preview } = await import('astro');
  const server = await preview({ root: process.cwd(), logLevel: 'error', server: { port } });
  return { url: `http://localhost:${port}/`, close: () => server.stop() };
}

/** Thrown when the page is not the home: the measurement is then inconclusive. */
class NotTheHome extends Error {}

const p95 = (values: number[]): number => {
  const v = [...values].sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.floor(0.95 * v.length))] ?? 0;
};

async function measureOnce(browser: Browser, url: string): Promise<Run> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    // Every requestAnimationFrame callback is timed, summed per frame, while recording.
    await page.addInitScript(() => {
      const w = window as unknown as { perfRec: boolean; perfScript: Map<number, number> };
      w.perfRec = false;
      w.perfScript = new Map();
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) =>
        raf((t) => {
          const a = performance.now();
          try {
            cb(t);
          } finally {
            if (w.perfRec) w.perfScript.set(t, (w.perfScript.get(t) ?? 0) + performance.now() - a);
          }
        });
    });
    // ?rec: the trip develops at once and exposes its scroll (core/app.ts).
    const rec = new URL(url);
    rec.searchParams.set('rec', '1');
    await page.goto(rec.href, { waitUntil: 'load' });
    const isHome = await page
      .waitForFunction(() => !!(window as unknown as { __lx?: unknown }).__lx, null, {
        timeout: 120_000,
      })
      .then(() => true)
      .catch(() => false);
    if (!isHome) throw new NotTheHome(`${url} did not start the trip: it is not the home`);
    await page.locator('[data-enter="muted"]').click();
    // The intro (out of black, the helmet), then the CPU slows down for the flight only.
    await page.waitForTimeout(4000);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: budget.cpuSlowdown });

    const { frames, script, flew } = await page.evaluate(
      ([to, n]) =>
        new Promise<{ frames: number[]; script: number[]; flew: number }>((done) => {
          const w = window as unknown as {
            perfRec: boolean;
            perfScript: Map<number, number>;
            __lx: {
              scroll: { s: number; fly(s: number, t: number): void; update(dt: number): void };
            };
          };
          const sc = w.__lx.scroll;
          const step = sc.update.bind(sc);
          sc.update = () => step(1 / 60);
          sc.fly(to ?? 0, (n ?? 0) / 60);
          const frames: number[] = [];
          let last = 0;
          let k = 0;
          w.perfScript.clear();
          w.perfRec = true;
          const tick = (t: number): void => {
            if (last) frames.push(t - last);
            last = t;
            if (++k < (n ?? 0) + 30) requestAnimationFrame(tick);
            else {
              w.perfRec = false;
              done({ frames, script: [...w.perfScript.values()], flew: sc.s });
            }
          };
          requestAnimationFrame(tick);
        }),
      [FLIGHT_TO, FLIGHT_FRAMES],
    );
    if (process.env['PERF_DEBUG']) console.log(frames.map((d) => Math.round(d)).join(' '));
    return {
      flew: Number(flew.toFixed(3)),
      p95ScriptMs: p95(script),
      vsyncs: vsyncHistogram(frames),
      ...frameStats(frames, budget.longFrameMs),
    };
  } finally {
    await context.close();
  }
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: {
      url: { type: 'string' },
      runs: { type: 'string' },
      json: { type: 'string' },
    },
  });
  const runs = Number(args.runs ?? FLIGHT_RUNS);
  const served = args.url ? null : await serveDist(4329);
  const url = args.url ?? served?.url ?? '';
  // CI points this at the runner's Chrome, the one Lighthouse uses too.
  const executablePath = process.env['CHROME_PATH'];
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const results: Run[] = [];
  const warnings: string[] = [];
  let error: string | undefined;
  try {
    for (let i = 0; i < runs; i++) {
      const r = await measureOnce(browser, url);
      results.push(r);
      console.log(
        `run ${i + 1} (flight): ${r.frames} frames, flew to ${r.flew} of ${FLIGHT_TO}, ` +
          `p95 frame ${r.p95FrameMs.toFixed(1)} ms, p95 script ${r.p95ScriptMs.toFixed(1)} ms, ` +
          `worst ${r.worstFrameMs.toFixed(1)} ms`,
      );
    }
  } catch (e) {
    // Not the home: inconclusive. Anything else that stops the flight is only a warning.
    if (e instanceof NotTheHome) error = e.message;
    else warnings.push(`the flight could not be measured: ${String(e)}`);
  } finally {
    await browser.close();
    await served?.close();
  }

  const longFramesPct = results.length ? median(results.map((r) => r.longFramesPct)) : 0;
  const p95FrameMs = results.length ? median(results.map((r) => r.p95FrameMs)) : 0;
  const p95ScriptMs = results.length ? median(results.map((r) => r.p95ScriptMs)) : 0;
  if (results.length && p95FrameMs > budget.maxP95FrameMs) {
    warnings.push(`p95 frame ${p95FrameMs.toFixed(1)} ms > ${budget.maxP95FrameMs} ms`);
  }
  if (results.length && longFramesPct > budget.maxLongFramesPct) {
    warnings.push(`long frames ${longFramesPct.toFixed(1)}% > ${budget.maxLongFramesPct}%`);
  }
  const summary = {
    url,
    kind: 'flight',
    warningOnly: true,
    cpuSlowdown: budget.cpuSlowdown,
    runs: results.length,
    longFramesPct,
    p95FrameMs,
    p95ScriptMs,
    budget,
    // A warning never fails the gate (perf/verdict-rules.ts reads `failures` and `error` only).
    failures: [] as string[],
    warnings,
    ...(error ? { error } : {}),
    results,
  };
  if (args.json) writeFileSync(args.json, JSON.stringify(summary, null, 2));

  if (error) {
    console.error(`Flight check could not run: ${error}`);
    return;
  }
  console.log(
    `median of ${results.length}: p95 frame ${p95FrameMs.toFixed(1)} ms, p95 script ` +
      `${p95ScriptMs.toFixed(1)} ms, CPU ${budget.cpuSlowdown}x slower (warning only, never blocks)`,
  );
  for (const w of warnings) console.log(`Warning: ${w}`);
}

await main();
