/**
 * After the last ray (handoff of 16/12/2026, the film cut Elias sent): cold dust and a few
 * oblique streaks passing from the top right to the bottom left, and the reflections that
 * carry the light from one surface to the next (pose.ts, `dustAt` and `reflectAt`). Drawn in
 * 2D over the picture, the one light layer both renderers share, so the swap between them in
 * the dark is never an empty screen.
 *
 * Nothing here keeps its own time: every mote's place is its frozen seed plus how far the flow
 * has carried it on the passage's clock, so a rewind draws the same dust the same way, and a
 * stop leaves it drifting only a little. With reduced motion the dust stands still and the
 * streaks are not drawn.
 */
import { flowAt } from './timing';
import type { Dust, Reflection } from './pose';

const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** The way everything passes: from the top right to the bottom left (screen, y down). */
const DIR = { x: -Math.SQRT1_2, y: Math.SQRT1_2 } as const;

/**
 * How far the flow has carried the dust by T (screen heights): the integral of V over the
 * passage's clock, tabulated once, from the last ray on.
 */
const FROM = 4.5;
const STEP = 0.01;
const TRAVEL: number[] = (() => {
  const out = [0];
  let sum = 0;
  for (let t = FROM; t < 9; t += STEP) {
    sum += (0.04 + flowAt(t) * 0.11) * STEP;
    out.push(sum);
  }
  return out;
})();
const travel = (t: number): number => {
  const i = Math.max(0, (t - FROM) / STEP);
  const k = Math.min(TRAVEL.length - 2, Math.floor(i));
  const f = Math.min(1, i - k);
  return (TRAVEL[k] ?? 0) * (1 - f) + (TRAVEL[k + 1] ?? 0) * f;
};

interface Mote {
  x: number;
  y: number;
  /** Near (1) or far (0.3): the near ones pass faster and larger. */
  z: number;
  size: number;
  tone: number;
}

export interface SprayLayer {
  /**
   * `t` the plan's clock, `light` the near light (E), `drift` seconds of real time for the
   * little drift at a stop (0 with reduced motion).
   */
  draw(
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    dust: Dust,
    reflections: readonly Reflection[],
    light: number,
    drift: number,
  ): void;
}

/** `motes` of cold dust and `streaks` oblique streaks (fewer on a phone). */
export function createSpray(motes: number, streaks: number, still: boolean): SprayLayer {
  const rnd = seeded(1414);
  const make = (): Mote => ({
    x: rnd(),
    y: rnd(),
    z: 0.3 + 0.7 * rnd() * rnd(),
    size: 0.5 + rnd() * 1.4,
    tone: rnd(),
  });
  const dust = Array.from({ length: motes }, make);
  const lines = Array.from({ length: streaks }, make);
  const wrap = (v: number): number => v - Math.floor(v);
  return {
    draw(g, w, h, t, d, reflections, light, drift) {
      const k = d.amount * light;
      const span = Math.max(w, h) / h;
      g.save();
      g.globalCompositeOperation = 'lighter';
      if (k > 0.01) {
        const run = still ? 0 : travel(t) + drift * 0.01;
        for (const m of dust) {
          const go = run * (0.4 + m.z);
          const x = wrap(m.x + (DIR.x * go) / span) * w;
          const y = wrap(m.y + DIR.y * go) * h;
          const r = m.size * m.z * (h / 500 + 0.8);
          g.globalAlpha = Math.min(1, k * (0.6 + 1.2 * m.z) * (0.6 + 0.4 * m.tone));
          g.fillStyle = m.tone > 0.7 ? 'rgb(236, 226, 206)' : 'rgb(196, 214, 236)';
          g.fillRect(x - r / 2, y - r / 2, r, r);
        }
      }
      // A few streaks, oblique, only while the flow is fast; nothing bursts from the middle.
      const s = d.streaks * light;
      if (s > 0.01 && !still) {
        const v = flowAt(t) / 10;
        const run = travel(t) * 2.2;
        g.lineCap = 'round';
        for (const m of lines) {
          const go = run * (0.5 + m.z);
          const x = wrap(m.x + (DIR.x * go) / span) * w;
          const y = wrap(m.y + DIR.y * go) * h;
          const len = h * (0.05 + 0.25 * v * v) * m.z;
          g.globalAlpha = Math.min(1, s * (0.6 + 0.9 * m.z));
          g.strokeStyle = m.tone > 0.5 ? 'rgb(214, 226, 242)' : 'rgb(240, 222, 190)';
          g.lineWidth = Math.max(0.7, 1.6 * m.z);
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - DIR.x * len, y - DIR.y * len);
          g.stroke();
        }
      }
      // The reflections: a band of light crossing the view along the same way, then the thin
      // thread of the last one. Across the view: perpendicular to the way they pass.
      const diag = Math.hypot(w, h);
      for (const r of reflections) {
        const a = r.alpha * Math.min(1, light * 2.2);
        if (a <= 0.005) continue;
        const cx = w * (1 - r.at);
        const cy = h * r.at;
        const half = Math.max(1, (r.width * diag) / 2);
        const gr = g.createLinearGradient(
          cx - DIR.x * half,
          cy - DIR.y * half,
          cx + DIR.x * half,
          cy + DIR.y * half,
        );
        gr.addColorStop(0, 'rgba(210, 222, 240, 0)');
        gr.addColorStop(0.5, `rgba(226, 234, 246, ${a.toFixed(3)})`);
        gr.addColorStop(1, 'rgba(210, 222, 240, 0)');
        g.globalAlpha = 1;
        g.fillStyle = gr;
        g.beginPath();
        // The band across the whole view (a quad along the other diagonal).
        const ax = -DIR.y;
        const ay = DIR.x;
        const thin = r.width < 0.01;
        // The thread is shorter: it crosses the dark, it does not fill it.
        const reach = thin ? diag * 0.22 : diag;
        g.moveTo(cx - DIR.x * half + ax * reach, cy - DIR.y * half + ay * reach);
        g.lineTo(cx + DIR.x * half + ax * reach, cy + DIR.y * half + ay * reach);
        g.lineTo(cx + DIR.x * half - ax * reach, cy + DIR.y * half - ay * reach);
        g.lineTo(cx - DIR.x * half - ax * reach, cy - DIR.y * half - ay * reach);
        g.closePath();
        if (thin) {
          // Its ends fade: a thread of light, not a ruled line.
          g.save();
          g.clip();
          const end = g.createLinearGradient(
            cx + ax * reach,
            cy + ay * reach,
            cx - ax * reach,
            cy - ay * reach,
          );
          end.addColorStop(0, 'rgba(0,0,0,0)');
          end.addColorStop(0.5, `rgba(232, 238, 248, ${Math.min(1, a * 1.4).toFixed(3)})`);
          end.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = end;
          g.fillRect(0, 0, w, h);
          g.restore();
        } else g.fill();
      }
      g.restore();
    },
  };
}
