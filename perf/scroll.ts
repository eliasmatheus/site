// Scroll smoothness of the landing: a touch fling from the top of / to the end of the door to
// the journey, on a phone-sized Chromium with the CPU slowed down, counting the frames that take
// too long. Budgets: perf/budgets.json (pages.landing.scroll). Each run is a fresh page load and
// the verdict uses the median of the runs, so one noisy run does not fail the gate.
//
//   node perf/scroll.ts                     serves dist/ (run `npm run build` first)
//   node perf/scroll.ts --url https://...   measures a live site
//   node perf/scroll.ts --json out.json     also writes the numbers
//   PERF_DEBUG=1 node perf/scroll.ts        prints every frame time
//
// Exits with 1 when the median misses a budget.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium, type Browser } from '@playwright/test';
import budgets from './budgets.json' with { type: 'json' };
import { frameStats, median, vsyncHistogram, type FrameStats } from './stats.ts';

const budget = budgets.pages.landing.scroll;

interface Run extends FrameStats {
  distance: number;
  source: 'touch' | 'mouse';
  /** How many frames took 1, 2, 3... vsyncs, to see how close the frames sit to the limit. */
  vsyncs: Record<string, number>;
  /** How far the page actually scrolled: a gesture that does not scroll would look smooth. */
  scrolled: number;
  scrollEvents: number;
}

/** Serves dist/ with `astro preview`, like the E2E suite. */
async function serveDist(port: number): Promise<{ url: string; close: () => Promise<void> }> {
  const { preview } = await import('astro');
  const server = await preview({ root: process.cwd(), logLevel: 'error', server: { port } });
  return { url: `http://localhost:${port}/`, close: () => server.stop() };
}

async function measureOnce(browser: Browser, url: string): Promise<Run> {
  // iPhone-sized, like the mobile Lighthouse run and the E2E mobile projects.
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'load' });
  // Let the load settle at full speed, then slow the CPU down for the scroll only.
  await page.waitForTimeout(500);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: budget.cpuSlowdown });

  // The landing ends with the door's section: past it the journey takes over. Without the
  // door this is not the landing (an error or bot-challenge page), so there is nothing to time.
  const distance = await page.evaluate(() => {
    const door = document.getElementById('door');
    return door ? Math.max(0, door.offsetTop + door.offsetHeight - window.innerHeight) : -1;
  });
  if (distance < 0) {
    await context.close();
    throw new Error(`${url} has no #door: it is not the landing (an error or challenge page?)`);
  }

  await page.evaluate(() => {
    const w = window as unknown as {
      perfFrames: number[];
      perfRecording: boolean;
      perfScrolls: number;
    };
    w.perfFrames = [];
    w.perfRecording = true;
    w.perfScrolls = 0;
    window.addEventListener('scroll', () => w.perfScrolls++, { passive: true });
    let last = 0;
    const tick = (now: number): void => {
      if (!w.perfRecording) return;
      w.perfFrames.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame((now) => {
      last = now;
      requestAnimationFrame(tick);
    });
  });

  // A real touch fling (compositor and main thread) at a brisk reading pace. Some headless
  // builds ignore synthetic touch; the mouse wheel then does the same scroll.
  let source: 'touch' | 'mouse' = 'touch';
  const fling = (gestureSourceType: 'touch' | 'mouse'): Promise<unknown> =>
    cdp.send('Input.synthesizeScrollGesture', {
      x: 195,
      y: 600,
      yDistance: -distance,
      speed: 1500,
      gestureSourceType,
    });
  await fling('touch');
  if ((await page.evaluate(() => window.scrollY)) < distance * 0.9) {
    source = 'mouse';
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      const w = window as unknown as { perfFrames: number[]; perfScrolls: number };
      w.perfFrames.length = 0;
      w.perfScrolls = 0;
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      (window as unknown as { perfFrames: number[] }).perfFrames.length = 0;
    });
    await fling('mouse');
  }

  const { deltas, scrolled, scrollEvents } = await page.evaluate(() => {
    const w = window as unknown as {
      perfFrames: number[];
      perfRecording: boolean;
      perfScrolls: number;
    };
    w.perfRecording = false;
    return {
      deltas: w.perfFrames,
      scrolled: Math.round(window.scrollY),
      scrollEvents: w.perfScrolls,
    };
  });
  if (process.env['PERF_DEBUG']) console.log(deltas.map((d) => Math.round(d)).join(' '));
  await context.close();
  // The frames only mean something if the page really moved under the finger.
  if (scrolled < distance * 0.9 || scrollEvents < 10) {
    throw new Error(
      `The scroll gesture did not scroll the landing: ${scrolled} of ${distance}px, ` +
        `${scrollEvents} scroll events, ${deltas.length} frames (${source}).`,
    );
  }
  return {
    distance,
    source,
    scrolled,
    scrollEvents,
    vsyncs: vsyncHistogram(deltas),
    ...frameStats(deltas, budget.longFrameMs),
  };
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: {
      url: { type: 'string' },
      runs: { type: 'string' },
      json: { type: 'string' },
    },
  });
  const runs = Number(args.runs ?? process.env['PERF_RUNS'] ?? budgets.runs);
  const served = args.url ? null : await serveDist(4329);
  const url = args.url ?? served?.url ?? '';
  // CI points this at the runner's Chrome, the one Lighthouse uses too.
  const executablePath = process.env['CHROME_PATH'];
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const results: Run[] = [];
  try {
    for (let i = 0; i < runs; i++) {
      const r = await measureOnce(browser, url);
      results.push(r);
      console.log(
        `run ${i + 1} (${r.source}): ${r.frames} frames, scrolled ${r.scrolled} of ${r.distance}px (${r.scrollEvents} scroll events), ` +
          `${r.longFrames} over ${budget.longFrameMs} ms ` +
          `(${r.longFramesPct.toFixed(1)}%), p95 ${r.p95FrameMs.toFixed(1)} ms, worst ${r.worstFrameMs.toFixed(1)} ms`,
      );
    }
  } catch (error) {
    // Keep the reason next to the numbers: the JSON is uploaded even when the log is not read.
    if (args.json)
      writeFileSync(args.json, JSON.stringify({ url, error: String(error), results }, null, 2));
    throw error;
  } finally {
    await browser.close();
    await served?.close();
  }

  const longFramesPct = median(results.map((r) => r.longFramesPct));
  const p95FrameMs = median(results.map((r) => r.p95FrameMs));
  const failures: string[] = [];
  if (longFramesPct > budget.maxLongFramesPct) {
    failures.push(`long frames ${longFramesPct.toFixed(1)}% > ${budget.maxLongFramesPct}%`);
  }
  if (p95FrameMs > budget.maxP95FrameMs) {
    failures.push(`p95 frame ${p95FrameMs.toFixed(1)} ms > ${budget.maxP95FrameMs} ms`);
  }
  const summary = {
    url,
    cpuSlowdown: budget.cpuSlowdown,
    runs,
    longFramesPct,
    p95FrameMs,
    budget,
    failures,
    results,
  };
  if (args.json) writeFileSync(args.json, JSON.stringify(summary, null, 2));

  console.log(
    `median of ${runs}: ${longFramesPct.toFixed(1)}% frames over ${budget.longFrameMs} ms ` +
      `(budget ${budget.maxLongFramesPct}%), p95 ${p95FrameMs.toFixed(1)} ms (budget ${budget.maxP95FrameMs} ms), ` +
      `CPU ${budget.cpuSlowdown}x slower`,
  );
  if (failures.length) {
    console.error(`Scroll budget missed: ${failures.join('; ')}`);
    process.exitCode = 1;
  } else {
    console.log('Scroll budget met.');
  }
}

await main();
