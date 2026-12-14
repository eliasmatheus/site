import { describe, expect, it } from 'vitest';
import { driveAt } from '../scenes/earth/frame';
import { TALL, WIDE, along, launchFrame, shotFor, uncovered, type Pt, type Screen } from './launch';
import { BOARD, EDGE, LIFT, PATH, START_AUTOPILOT, START_STOPS } from './stops';
import { EMBER_GO, JET_OUT, emberAt, stillNozzle } from './launch';

/** The painting as main.ts lays it out on a desktop and on a phone (CSS px). */
const desktop: Screen = {
  w: 1440,
  h: 900,
  hero: { feet: [700, 1159], h: 990 },
  base: [1049, 617],
  below: 13,
};
const phone: Screen = {
  w: 390,
  h: 844,
  hero: { feet: [120, 1000], h: 560 },
  base: [328, 682],
  below: 0,
};
const screens = [desktop, phone] as const;
const ps = Array.from({ length: 401 }, (_, i) => i / 400);

describe('the stops', () => {
  it('are 0, A, B, C, D, each played by itself at its own pace', () => {
    expect(START_STOPS).toEqual([0, EDGE, PATH, BOARD, LIFT]);
    expect(START_AUTOPILOT.map((a) => [a.from, a.to])).toEqual([
      [0, EDGE],
      [EDGE, PATH],
      [PATH, BOARD],
      [BOARD, LIFT],
    ]);
    expect(START_AUTOPILOT.map((a) => a.ms)).toEqual([3200, 2400, 2000, 1600]);
  });
});

describe('A, the lip', () => {
  it('is the painting as he walked to it: nothing of the launch yet', () => {
    for (const sc of screens) {
      const f = launchFrame(EDGE, 0, sc, driveAt);
      expect(f.walk).toBe(1);
      expect(Math.abs(f.plate.dx) + Math.abs(f.plate.dy)).toBe(0);
      expect(f.plate.a).toBe(1);
      expect(f.coast.a).toBe(0);
      expect(f.path.y).toBeGreaterThanOrEqual(sc.h);
      expect(f.hero).toEqual({ feet: sc.hero.feet, k: 1, a: 1 });
      expect(f.ledge).toBe(1);
      expect(f.fg).toBe(1);
    }
  });

  it('is reached by the walk alone', () => {
    for (const p of ps.filter((v) => v <= EDGE)) {
      const f = launchFrame(p, 0, desktop, driveAt);
      expect(f.walk).toBeCloseTo(p / EDGE, 9);
      expect(f.hero.k).toBe(1);
      expect(f.coast.a).toBe(0);
    }
  });
});

describe('B, the path (keyframe 04)', () => {
  it('desktop: small on the path at the lower left, the base lit at the right', () => {
    const f = launchFrame(PATH, 0, desktop, driveAt);
    const { w, h } = desktop;
    expect(f.hero.feet[0] / w).toBeCloseTo(0.34, 2);
    expect(f.hero.feet[1] / h).toBeCloseTo(0.87, 2);
    expect((f.hero.k * desktop.hero.h) / h).toBeCloseTo(WIDE.heroB, 3);
    expect(f.coast.a).toBe(1);
    expect(f.plate.a).toBe(0);
    const baseX = f.coast.x + WIDE.pad.x * f.coast.s;
    expect(baseX / w).toBeGreaterThan(0.68);
    expect(baseX / w).toBeLessThan(0.8);
    expect(f.warm).toBeGreaterThan(0.3);
  });

  it('phone: him and the base in the middle, the base over his helmet', () => {
    const f = launchFrame(PATH, 0, phone, driveAt);
    const { w, h } = phone;
    expect(f.hero.feet[0] / w).toBeCloseTo(0.5, 1);
    expect(f.hero.feet[1] / h).toBeCloseTo(0.94, 2);
    const baseY = f.coast.y + TALL.pad.y * f.coast.s;
    const helmet = f.hero.feet[1] - f.hero.k * phone.hero.h;
    expect(baseY).toBeLessThan(helmet);
  });
});

describe('C, boarding (keyframe 05, no flame)', () => {
  it('he is gone behind the bush, the path out of the picture, the base where 05 has it', () => {
    for (const sc of screens) {
      const sh = shotFor(sc.w / sc.h);
      const f = launchFrame(BOARD, 0, sc, driveAt);
      expect(f.hero.a).toBe(0);
      expect(f.path.y).toBeGreaterThanOrEqual(sc.h);
      expect(f.warm).toBe(0);
      const base: Pt = [f.coast.x + sh.pad.x * f.coast.s, f.coast.y + sh.pad.y * f.coast.s];
      // On the base, unless the coast had to slide to cover the screen.
      expect(Math.abs(base[1] / sc.h - sh.baseC[1])).toBeLessThan(0.01);
      expect(Math.abs(base[0] / sc.w - sh.baseC[0])).toBeLessThan(0.08);
    }
  });

  it('he is still in sight until the bush takes him: his helmet goes last', () => {
    for (const sc of screens) {
      const sh = shotFor(sc.w / sc.h);
      for (const p of ps.filter((v) => v > PATH && v < BOARD)) {
        const f = launchFrame(p, 0, sc, driveAt);
        if (f.hero.a > 0) continue;
        // Once he is not drawn, all of him is below the bush's top, right of its edge.
        const crest = along(sh.trail, 1);
        const crestY = f.path.y + crest[1] * f.path.s;
        const helmet = f.hero.feet[1] - f.hero.k * sc.hero.h;
        expect(helmet).toBeGreaterThan(crestY);
        expect(f.hero.feet[0]).toBeGreaterThan(f.bush);
      }
    }
  });
});

describe('D, lift-off (keyframe 05)', () => {
  it('the engines lit, the steam open, the reflection down the water, the nose high', () => {
    for (const sc of screens) {
      const sh = shotFor(sc.w / sc.h);
      const f = launchFrame(LIFT, 0, sc, driveAt);
      expect(f.ignite).toBe(1);
      expect(f.steam).toBe(1);
      expect(f.reflect).toBe(1);
      const nose = f.rocket.engine - f.rocket.h;
      expect(nose / sc.h).toBeCloseTo(sh.nose, 2);
    }
  });

  it('no flame, no steam and no reflection before boarding is over', () => {
    for (const sc of screens) {
      for (const p of ps.filter((v) => v <= BOARD)) {
        const f = launchFrame(p, 0, sc, driveAt);
        expect(f.ignite + f.steam + f.reflect + f.lift).toBe(0);
      }
    }
  });

  it('lights first, climbs after', () => {
    const early = launchFrame(BOARD + (LIFT - BOARD) * 0.3, 0, desktop, driveAt);
    expect(early.ignite).toBe(1);
    expect(early.lift).toBe(0);
  });
});

describe('every point between', () => {
  it('leaves no part of the screen uncovered', () => {
    for (const sc of [desktop, phone, { ...desktop, w: 1600 }, { ...phone, w: 430, h: 932 }]) {
      const sh = shotFor(sc.w / sc.h);
      for (const p of ps) {
        expect(uncovered(launchFrame(p, 0, sc, driveAt), sc, sh), `at ${p}`).toBe(0);
      }
    }
  });

  it('moves a little for a little scroll: no jumps, both ways', () => {
    for (const sc of screens) {
      for (let i = 1; i < ps.length; i++) {
        const a = launchFrame(ps[i - 1] ?? 0, 0, sc, driveAt);
        const b = launchFrame(ps[i] ?? 0, 0, sc, driveAt);
        // A 400th of the scene: a step of 2 s plays it in 20 ms, a frame or so.
        const jump = (x: number, y: number): number => Math.abs(x - y) / sc.h;
        expect(jump(a.coast.y, b.coast.y)).toBeLessThan(0.05);
        expect(jump(a.coast.x, b.coast.x)).toBeLessThan(0.05);
        expect(jump(a.path.y, b.path.y)).toBeLessThan(0.05);
        expect(jump(a.rocket.engine, b.rocket.engine)).toBeLessThan(0.05);
        if (a.hero.a > 0 && b.hero.a > 0) {
          expect(jump(a.hero.feet[0], b.hero.feet[0])).toBeLessThan(0.03);
          expect(jump(a.hero.feet[1], b.hero.feet[1])).toBeLessThan(0.03);
          expect(Math.abs(Math.log(a.hero.k / b.hero.k))).toBeLessThan(0.05);
        }
        expect(Math.abs(a.coast.a - b.coast.a)).toBeLessThan(0.05);
        // The core lights fast, on purpose: a third of a second.
        expect(Math.abs(a.ignite - b.ignite)).toBeLessThan(0.08);
      }
    }
  });
});

describe('into orbit (D to the Earth departure)', () => {
  it('the flame becomes a point that ends on the ring ship drive', () => {
    for (const sc of screens) {
      const drive = driveAt(sc.w, sc.h);
      expect(launchFrame(LIFT, 0, sc, driveAt).ember.a).toBe(0);
      const there = launchFrame(LIFT, 0.43, sc, driveAt);
      expect(there.ember.x).toBeCloseTo(drive[0], 6);
      expect(there.ember.y).toBeCloseTo(drive[1], 6);
      expect(there.ember.a).toBeGreaterThan(0.5);
      expect(launchFrame(LIFT, 0.5, sc, driveAt).ember.a).toBe(0);
      // The rocket itself is gone well before: one vehicle on the screen at a time.
      expect(launchFrame(LIFT, 0.35, sc, driveAt).rocket.a).toBe(0);
    }
  });

  it('the drive is on the screen, where the Earth departure starts', () => {
    for (const sc of screens) {
      const [x, y] = driveAt(sc.w, sc.h);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(sc.w);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(sc.h);
    }
  });

  it('only past D: before it, nothing tilts', () => {
    expect(launchFrame(BOARD, 0.4, desktop, driveAt).depart).toBe(0);
  });
});

describe('one engine light at a time (Astra, round 1 of #132)', () => {
  const outs = Array.from({ length: 201 }, (_, i) => (i / 200) * 0.5);

  it('the ember sits on the nozzle for as long as the jet shows', () => {
    for (const sc of screens) {
      for (const out of outs) {
        const f = launchFrame(LIFT, out, sc, driveAt);
        if (f.ignite <= 0.001 || f.ember.a <= 0.001) continue;
        const off = Math.hypot(f.ember.x - f.rocket.x, f.ember.y - f.rocket.engine);
        expect(off, `ember off the nozzle at ${out} with the jet at ${f.ignite}`).toBeLessThan(1);
      }
    }
  });

  it('the jet is out before the ember leaves', () => {
    for (const sc of screens) {
      expect(launchFrame(LIFT, JET_OUT[1], sc, driveAt).ignite).toBe(0);
      expect(launchFrame(LIFT, JET_OUT[1], sc, driveAt).ember.a).toBeGreaterThan(0.9);
    }
  });
});

describe('the reflection stays on the water (Astra, round 1 of #132)', () => {
  it('never runs past the near shore, on any screen, at any point', () => {
    for (const sc of [desktop, phone, { ...phone, w: 430, h: 932 }, { ...desktop, w: 1600 }]) {
      const sh = shotFor(sc.w / sc.h);
      for (const p of ps.filter((v) => v >= BOARD)) {
        const f = launchFrame(p, 0, sc, driveAt);
        const shore = f.coast.y + sh.shore * f.coast.s;
        expect(f.reflection.bottom, `at ${p}`).toBeLessThanOrEqual(shore + 1e-6);
        expect(f.reflection.bottom).toBeGreaterThanOrEqual(f.reflection.top);
      }
    }
  });

  it('on a phone it ends above the leaves in front, well short of the screen bottom', () => {
    const f = launchFrame(LIFT, 0, phone, driveAt);
    expect(f.reflection.bottom).toBeGreaterThan(f.reflection.top + phone.h * 0.1);
    expect(f.reflection.bottom).toBeLessThan(phone.h * 0.85);
  });
});

describe('the tilt into orbit keeps the coast in the picture', () => {
  it('the shore is still on the screen at the middle of the flight', () => {
    for (const sc of screens) {
      const sh = shotFor(sc.w / sc.h);
      const f = launchFrame(LIFT, 0.5, sc, driveAt);
      expect(f.coast.y + sh.pad.y * f.coast.s).toBeLessThan(sc.h);
    }
  });
});

describe('the ember on the still (Astra, round 2 of #132)', () => {
  it('sits on still D nozzle as the page crops it, not on the live picture', () => {
    // Still D is the picture at 1600 by 900 (or 900 by 1600), cover-fitted and centred: on a
    // 1440 by 900 screen its base is 80 px left of where it was drawn, at 1008, not at 979.
    const [x] = stillNozzle(1440, 900);
    expect(x).toBeCloseTo(0.68 * 1600 - 80, 0);
    const live = launchFrame(LIFT, 0, desktop, driveAt).rocket.x;
    expect(Math.abs(x - live)).toBeGreaterThan(20);
    // A 16:9 screen shows the still as it was drawn: there both agree.
    const wide: Screen = { ...desktop, w: 1600, h: 900 };
    expect(stillNozzle(1600, 900)[0]).toBeCloseTo(launchFrame(LIFT, 0, wide, driveAt).rocket.x, 6);
    expect(stillNozzle(1600, 900)[1]).toBeCloseTo(
      launchFrame(LIFT, 0, wide, driveAt).rocket.engine,
      6,
    );
  });

  it('stays on the nozzle until the jet is out, then heads for the drive', () => {
    const from: Pt = [10, 20];
    const to: Pt = [300, 40];
    for (let o = 0; o <= EMBER_GO[0]; o += 0.005) {
      const e = emberAt(o, from, to);
      expect([e.x, e.y]).toEqual(from);
    }
    const there = emberAt(EMBER_GO[1], from, to);
    expect([there.x, there.y]).toEqual(to);
  });
});
