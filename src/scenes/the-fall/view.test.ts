import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BOTTOM_AT, fallState } from './beats';
import { COMPUTER, pathAt } from './path';
import { aim, createView, type Sizable } from './view';

/**
 * A stand-in for three's WebGLRenderer sizing: it starts at the canvas's own pixel size, as
 * the real one does, and keeps whatever it is given.
 */
const renderer = (canvas: { width: number; height: number }): Sizable & { size: number[] } => {
  const r = {
    size: [canvas.width, canvas.height],
    setSize(w: number, h: number) {
      r.size = [w, h];
      canvas.width = w;
      canvas.height = h;
    },
  };
  return r;
};

/** The first computer's monitor face, as src/scenes/the-fall/memories.ts builds it. */
const monitor = (() => {
  const g = new Object3D();
  const face = pathAt(1);
  g.position.set(COMPUTER.x, COMPUTER.y, COMPUTER.z);
  g.lookAt(face.x, COMPUTER.y, face.z);
  g.scale.setScalar(1.3);
  g.updateMatrixWorld(true);
  return [
    [-2.3, -1.9],
    [2.3, -1.9],
    [2.3, 1.9],
    [-2.3, 1.9],
  ].map(([x = 0, y = 0]) => new Vector3(x, y, 1).applyMatrix4(g.matrixWorld));
})();

/**
 * One build of the world on a canvas (as the controller does on each onBuild) and the CRT's
 * width over height on screen, in CSS px, at the first computer's stop.
 */
const crtRatio = (canvas: { width: number; height: number }, w: number, h: number): number => {
  const cam = new PerspectiveCamera(62, 1, 0.1, 400);
  const view = createView(renderer(canvas), cam);
  view.fit(w, h);
  const s = fallState(BOTTOM_AT);
  aim(cam, { fall: s.fall, through: s.through, lookX: 0, lookY: 0, speed: 0, now: 0 }, w, h, true);
  cam.updateMatrixWorld(true);
  const pts = monitor.map((v) => v.clone().project(cam));
  const xs = pts.map((p) => ((p.x + 1) / 2) * w);
  const ys = pts.map((p) => ((1 - p.y) / 2) * h);
  return (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
};

describe('the CRT keeps its shape across rebuilds', () => {
  for (const [name, w, h] of [
    ['desktop', 1440, 900],
    ['phone', 390, 844],
  ] as const) {
    for (const dpr of [1, 1.5]) {
      it(`${name} at ${dpr}x: the same ratio on the way down, back up and down again`, () => {
        // The first build gets a canvas at the default size; later ones get the gl slot's fresh
        // canvas, a clone that already has the last renderer's pixel size.
        const first = crtRatio({ width: 300, height: 150 }, w, h);
        const clone = () => ({ width: Math.round(w * dpr), height: Math.round(h * dpr) });
        const back = crtRatio(clone(), w, h);
        const again = crtRatio(clone(), w, h);
        expect(back).toBeCloseTo(first, 6);
        expect(again).toBeCloseTo(first, 6);
        // A monitor 4.6 by 3.8 seen almost head on: wider than tall, not stretched.
        expect(first).toBeGreaterThan(1);
        expect(first).toBeLessThan(1.6);
      });
    }
  }

  it('fits only when the canvas changes size', () => {
    const cam = new PerspectiveCamera(62, 1, 0.1, 400);
    const view = createView(renderer({ width: 1440, height: 900 }), cam);
    expect(view.fit(1440, 900)).toBe(true);
    expect(cam.aspect).toBeCloseTo(1.6);
    expect(view.fit(1440, 900)).toBe(false);
    expect(view.fit(390, 844)).toBe(true);
    expect(cam.aspect).toBeCloseTo(390 / 844);
  });
});
