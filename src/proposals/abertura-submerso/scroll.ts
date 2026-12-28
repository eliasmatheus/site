/**
 * The scroll, without a scrolling page, as in the journey (core/input.ts): wheel, touch and keys
 * move one number and the climb follows with a little lag. Input made before the 3D is ready is
 * kept, so the first turn of the wheel is never lost.
 */
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Wheel pixels, and screen heights of a finger, from the bottom to the church. */
const WHEEL = 4200;
const TOUCH = 2.3;
/** The most the climb moves per second, so a hard flick still crosses the line in view. */
const MAX_SPEED = 0.42;

export interface Climb {
  readonly p: number;
  readonly speed: number;
  update(dt: number): void;
  jump(p: number): void;
}

export function createClimb(o: {
  reduced: boolean;
  stops: readonly number[];
  onStep(): void;
}): Climb {
  let target = 0;
  let p = 0;
  let speed = 0;
  let coast = 0;
  let quiet = 0;
  let pilot: { from: number; to: number; t: number; d: number } | null = null;
  const step = (dir: 1 | -1): void => {
    const from = pilot ? pilot.to : target;
    const list = dir > 0 ? o.stops : [...o.stops].reverse();
    const to = list.find((s) => (s - from) * dir > 0.01);
    if (to === undefined) return;
    if (o.reduced) {
      target = p = to;
      o.onStep();
    } else pilot = { from: target, to, t: 0, d: 1.2 + Math.abs(to - target) * 5 };
  };
  const nudge = (d: number): void => {
    pilot = null;
    target = clamp01(target + d);
  };
  addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1);
      if (o.reduced) {
        if (Math.abs(dy) > 4 && quiet <= 0) step(dy > 0 ? 1 : -1);
        quiet = 0.6;
        return;
      }
      coast = 0;
      nudge(Math.max(-0.06, Math.min(0.06, dy / WHEEL)));
    },
    { passive: false },
  );
  let lastY = 0;
  let startY = 0;
  let lastT = 0;
  let vel = 0;
  let touching = false;
  addEventListener(
    'touchstart',
    (e) => {
      lastY = startY = e.touches[0]?.clientY ?? 0;
      lastT = performance.now();
      vel = coast = 0;
      touching = true;
      pilot = null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      if (!touching) return;
      e.preventDefault();
      const y = e.touches[0]?.clientY ?? lastY;
      const now = performance.now();
      const d = (lastY - y) / (innerHeight * TOUCH);
      vel = vel * 0.6 + (d / Math.max(0.006, (now - lastT) / 1000)) * 0.4;
      lastY = y;
      lastT = now;
      if (!o.reduced) nudge(d);
    },
    { passive: false },
  );
  addEventListener('touchend', () => {
    touching = false;
    if (o.reduced) {
      if (Math.abs(startY - lastY) > 30) step(startY > lastY ? 1 : -1);
    } else if (performance.now() - lastT < 80) {
      coast = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, vel * 0.65));
    }
  });
  addEventListener('keydown', (e) => {
    const on = e.target instanceof Element && e.target.closest('button, a[href], summary');
    if ((e.key === ' ' || e.key === 'Enter') && on) return;
    const down = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
    const up = e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
    if (!down && !up) return;
    e.preventDefault();
    step(down ? 1 : -1);
  });
  return {
    get p() {
      return p;
    },
    get speed() {
      return speed;
    },
    jump(to) {
      target = p = clamp01(to);
    },
    update(dt) {
      quiet = Math.max(0, quiet - dt);
      if (pilot) {
        pilot.t += dt;
        const t = Math.min(1, pilot.t / pilot.d);
        target = pilot.from + (pilot.to - pilot.from) * t * t * t * (t * (t * 6 - 15) + 10);
        if (t >= 1) pilot = null;
      } else if (Math.abs(coast) > 1e-3) {
        target = clamp01(target + coast * dt);
        coast *= Math.exp(-dt * 1.7);
      }
      const was = p;
      if (o.reduced) p = target;
      else {
        const move = (target - p) * (1 - Math.exp(-dt * 3.6));
        p += Math.max(-MAX_SPEED * dt, Math.min(MAX_SPEED * dt, move));
        if (Math.abs(target - p) < 1e-5) p = target;
        // The hand never runs far ahead of the picture.
        target = Math.max(p - 0.16, Math.min(p + 0.16, target));
      }
      speed = dt > 0 ? (p - was) / dt : 0;
    },
  };
}
