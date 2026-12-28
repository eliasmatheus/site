/**
 * Half turn, the scroll: wheel, finger and keys move one number, 0 to 1, and the shot follows it
 * like something with weight. Its speed has a ceiling, so a hard flick never spins the horizon.
 */
export interface Scroll {
  readonly s: number;
  readonly speed: number;
  enabled: boolean;
  update(dt: number): void;
  fly(to: number, seconds?: number): void;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** Where a key press or a step stops: the four frames of the shot. */
export const MARKS = [0, 0.3, 0.8, 1] as const;
/** Pixels of wheel, and screens of finger, for the whole shot. */
const WHEEL_SPAN = 3400;
const TOUCH_SPAN = 2.3;
/** The whole shot in no less than about five seconds. */
const MAX_SPEED = 0.21;

export function createScroll(o: { reduced: boolean; onStep(): void }): Scroll {
  let s = 0;
  let target = 0;
  let speed = 0;
  let coast = 0;
  let pilot: { from: number; to: number; t: number; d: number } | null = null;
  let lastStep = -1e9;

  const step = (dir: 1 | -1): void => {
    const from = pilot ? pilot.to : target;
    const next =
      dir > 0
        ? MARKS.find((m) => m > from + 0.01)
        : [...MARKS].reverse().find((m) => m < from - 0.01);
    if (next !== undefined) api.fly(next, 1.4 + Math.abs(next - s) * 6);
  };
  const push = (d: number): void => {
    if (o.reduced) {
      const t = performance.now();
      if (Math.abs(d) < 0.001 || t - lastStep < 700) return;
      lastStep = t;
      step(d > 0 ? 1 : -1);
      return;
    }
    pilot = null;
    target = clamp01(target + d);
  };

  const api: Scroll = {
    enabled: false,
    get s() {
      return s;
    },
    get speed() {
      return speed;
    },
    fly(to, seconds = 5) {
      coast = 0;
      if (o.reduced) {
        if (to !== target) o.onStep();
        target = s = clamp01(to);
        return;
      }
      pilot = { from: s, to: clamp01(to), t: 0, d: seconds };
    },
    update(dt) {
      const prev = s;
      if (pilot) {
        pilot.t += dt;
        const x = Math.min(1, pilot.t / pilot.d);
        target = pilot.from + (pilot.to - pilot.from) * (x * x * (3 - 2 * x));
        if (x >= 1) pilot = null;
      } else if (Math.abs(coast) > 1e-4) {
        target = clamp01(target + coast * dt);
        coast *= Math.exp(-dt * 2.4);
      }
      // The hand never gets far ahead of the shot.
      target = Math.min(s + 0.09, Math.max(s - 0.09, target));
      const want = Math.min(MAX_SPEED, Math.max(-MAX_SPEED, (target - s) * 4.2));
      speed += (want - speed) * (1 - Math.exp(-dt * 7));
      s = clamp01(s + speed * dt);
      if (Math.abs(target - s) < 2e-5 && Math.abs(speed) < 1e-4) s = target;
      if (dt > 0) speed = (s - prev) / dt;
    },
  };

  addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (!api.enabled) return;
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
      coast = 0;
      push((e.deltaY * unit) / WHEEL_SPAN);
    },
    { passive: false },
  );

  let y = 0;
  let t = 0;
  let v = 0;
  let touching = false;
  let startY = 0;
  addEventListener(
    'touchstart',
    (e) => {
      y = startY = e.touches[0]?.clientY ?? 0;
      t = performance.now();
      v = 0;
      coast = 0;
      touching = true;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      if (!touching) return;
      e.preventDefault();
      const ny = e.touches[0]?.clientY ?? y;
      const nt = performance.now();
      const d = (y - ny) / (innerHeight * TOUCH_SPAN);
      v = v * 0.6 + (d / Math.max(0.006, (nt - t) / 1000)) * 0.4;
      y = ny;
      t = nt;
      if (api.enabled && !o.reduced) push(d);
    },
    { passive: false },
  );
  addEventListener('touchend', () => {
    if (!touching) return;
    touching = false;
    if (!api.enabled) return;
    if (o.reduced) {
      if (Math.abs(startY - y) > 30) push(startY > y ? 1 : -1);
    } else if (performance.now() - t < 80) coast = Math.min(0.3, Math.max(-0.3, v * 0.7));
  });

  addEventListener('keydown', (e) => {
    if (!api.enabled || (e.target instanceof Element && e.target.closest('button, a, summary')))
      if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) return;
    if (!api.enabled) return;
    const down = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
    const up = e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
    if (down || up) step(down ? 1 : -1);
    else if (e.key === 'Home') api.fly(0);
    else if (e.key === 'End') api.fly(1);
    else return;
    e.preventDefault();
  });
  return api;
}
