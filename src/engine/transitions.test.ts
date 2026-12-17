import { describe, expect, it } from 'vitest';
import { MODE_CONFIG } from './engine';
import { flashAt, layerStyle, type LayerStyle, type StageMode } from './layers';
import { glOwner } from './renderers';
import { createTimeline } from './timeline';
import { SCENES } from '../scenes/registry';

// The contract every transition of the real journey keeps, in every staging mode: what the
// stage shows between two scenes. src/engine/layers.test.ts covers each kind of flight on a
// made-up timeline; this walks every pair of neighbours the journey has, so a scene added or
// changed in the registry keeps it too.

const MODES: StageMode[] = ['fly', 'stack', 'fade'];
/** Fine enough to catch a jump between two frames of a glide. */
const STEP = 0.002;

const pairs = SCENES.slice(1).map((s, i) => ({ a: i, from: SCENES[i]?.id ?? '', to: s.id }));

/** Everything the stage shows at camera position f: each layer, and the flash over them. */
const picture = (mode: StageMode, f: number) => {
  const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
  return {
    layers: SCENES.map((_, j) => layerStyle(tl, f, j, mode)),
    flash: flashAt(tl, f, mode),
  };
};

/** No change of scale, place, blur or corners: the layer fills the screen as it is. */
const fullScreen = (s: LayerStyle): boolean =>
  s.transform === 'none' && s.filter === 'none' && s.radius < 1;

/** A cut: a flight through white (flash) or through the dark (dissolve), never with a card. */
const cut = (mode: StageMode, a: number): boolean =>
  (mode !== 'fade' && SCENES[a + 1]?.flash === true) ||
  SCENES.slice(a, a + 2).some((s) => s.dissolve === true);

/**
 * Whether a layer, whole, hides what is behind it: full screen, or past the camera (bigger than
 * the screen). A card in depth hides only part of the stage.
 */
const covers = (s: LayerStyle): boolean => {
  if (s.transform === 'none') return true;
  const z = /translate3d\(0px, 0px, (-?[\d.]+)px\)/.exec(s.transform)?.[1];
  return z !== undefined && Number(z) > 0;
};

/**
 * How much of layer j the visitor sees: its opacity, through the white and through every layer
 * in front of it (earlier scenes paint over later ones).
 */
const seen = ({ layers, flash }: ReturnType<typeof picture>, j: number): number => {
  const s = layers[j];
  if (!s?.visible) return 0;
  const through = layers
    .slice(0, j)
    .reduce((t, k) => (k.visible && covers(k) ? t * (1 - k.opacity) : t), 1 - flash);
  return s.opacity * through;
};

/** Positions of the flight from scene a to a + 1, from just after a to just before a + 1. */
const flight = (a: number): number[] =>
  Array.from({ length: Math.round(1 / STEP) - 1 }, (_, k) => a + (k + 1) * STEP);

describe('every transition of the journey', () => {
  for (const mode of MODES) {
    describe(mode, () => {
      for (const { a, from, to } of pairs) {
        const name = `${from} to ${to}`;

        it(`${name}: going down and coming back up, the same scene draws live off the hand-off`, () => {
          // The layers are a function of the camera alone. What depends on the way the visitor
          // came is the one WebGL context (renderers.ts): its owner keeps it a little past the
          // middle of a flight (HANDOFF_SLACK), so turning back halfway does not rebuild both.
          // Walked frame by frame both ways, a quarter of the way in or out, it is the same scene
          // whichever way the visitor came, and the nearer one when it draws with WebGL.
          const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
          const gl = SCENES.map((s) => s.gl === true);
          const walk = (from: number, to: number) => {
            const dir = Math.sign(to - from);
            const at = new Map<number, number>();
            let current = -1;
            for (let k = 0; k <= Math.round(Math.abs(to - from) / STEP); k++) {
              const f = Number((from + dir * k * STEP).toFixed(4));
              const visible = SCENES.map((_, j) => layerStyle(tl, f, j, mode).visible);
              current = glOwner({ gl, visible, f, current });
              at.set(Number((f - a).toFixed(4)), current);
            }
            return at;
          };
          const down = walk(a, a + 1);
          const up = walk(a + 1, a);
          for (const p of [0.25, 0.75]) {
            expect(up.get(p), `owner at ${p}, coming back up`).toBe(down.get(p));
            const near = p < 0.5 ? a : a + 1;
            // A scene past the camera may already be gone (fly): then nobody needs the context.
            if (gl[near] && layerStyle(tl, a + p, near, mode).visible) {
              expect(down.get(p), `owner at ${p}`).toBe(near);
            }
          }
          // In the middle, either scene of the pair may hold it, never another one.
          for (const owner of [down.get(0.5), up.get(0.5)]) {
            if (owner !== undefined && owner >= 0) expect([a, a + 1]).toContain(owner);
          }
        });

        it(`${name}: a layer at full opacity fills the screen, never a card in front`, () => {
          for (const f of flight(a)) {
            const { layers } = picture(mode, f);
            for (const [j, s] of layers.entries()) {
              if (!s.visible || s.opacity < 1) continue;
              expect(fullScreen(s), `${SCENES[j]?.id} at ${f.toFixed(3)}: ${s.transform}`).toBe(
                true,
              );
            }
          }
        });

        it(`${name}: one layer at most takes clicks, and only one that shows`, () => {
          for (const f of [a, ...flight(a), a + 1]) {
            const { layers } = picture(mode, f);
            const on = layers.flatMap((s, j) => (s.interactive ? [j] : []));
            expect(on.length, `at ${f.toFixed(3)}`).toBeLessThanOrEqual(1);
            for (const j of on) expect(layers[j]?.opacity).toBeGreaterThan(0);
          }
          // At rest exactly the scene the camera is on.
          for (const j of [a, a + 1]) {
            const { layers } = picture(mode, j);
            expect(layers.flatMap((s, k) => (s.interactive ? [k] : []))).toEqual([j]);
          }
        });

        it(`${name}: nothing the visitor sees pops from one frame to the next`, () => {
          // A seam (ScenePlacement.seam): both scenes draw one and the same picture, handed
          // from one layer to the other at the end of the flight (src/scenes/passage/session.ts).
          // The layer that shows it may change from one frame to the next; the picture may not.
          const seam = SCENES[a + 1]?.seam === true;
          const shown = (pic: ReturnType<typeof picture>, j: number): number =>
            seam && (j === a || j === a + 1) ? seen(pic, a) + seen(pic, a + 1) : seen(pic, j);
          let last = picture(mode, a);
          for (const f of [...flight(a), a + 1]) {
            const now = picture(mode, f);
            for (const j of SCENES.keys()) {
              // A cut through white swaps the scenes where the flash is all white, and a scene
              // behind a whole one may change unseen: what counts is what shows through.
              const jump = Math.abs(shown(now, j) - shown(last, j));
              const at = `${SCENES[j]?.id} from ${(f - STEP).toFixed(3)} to ${f.toFixed(3)}`;
              expect(jump, at).toBeLessThan(0.05);
            }
            expect(Math.abs(now.flash - last.flash), `the flash at ${f.toFixed(3)}`).toBeLessThan(
              0.05,
            );
            last = now;
          }
        });

        if (cut(mode, a)) {
          it(`${name} is a cut: both scenes full screen, and never the bare stage between`, () => {
            // Within REST_EPSILON (layers.ts) of either end the camera rests on that scene.
            for (const f of flight(a).slice(1, -1)) {
              const now = picture(mode, f);
              const { layers, flash } = now;
              for (const j of [a, a + 1]) {
                const s = layers[j];
                // Whatever shows of either is the whole screen.
                if (s && seen(now, j) > 0.001) {
                  expect(fullScreen(s), `${SCENES[j]?.id} at ${f.toFixed(3)}`).toBe(true);
                }
              }
              // A whole scene, or all white: no grey or black box of the stage around a picture.
              const whole = layers.some((s) => s.visible && s.opacity === 1 && fullScreen(s));
              expect(whole || flash > 0.99, `at ${f.toFixed(3)}`).toBe(true);
            }
          });
        }
      }
    });
  }
});

describe('the one WebGL context, going down and coming back up', () => {
  const gl = SCENES.map((s) => s.gl === true);
  for (const mode of MODES) {
    it(`${mode}: at rest on a WebGL scene it is that scene's, whichever way the visitor came`, () => {
      const tl = createTimeline(SCENES, MODE_CONFIG[mode]);
      /** Walks the camera from `start` to `end` as the engine does, frame by frame. */
      const walk = (start: number, end: number, step: number) => {
        let current = -1;
        const owners = new Map<number, number>();
        for (let f = start; step > 0 ? f <= end + 1e-9 : f >= end - 1e-9; f += step) {
          const at = Math.round(f * 1000) / 1000;
          const visible = SCENES.map((_, j) => layerStyle(tl, at, j, mode).visible);
          current = glOwner({ gl, visible, f: at, current });
          // Never a scene off screen.
          if (current >= 0) expect(visible[current], `owner at ${at}`).toBe(true);
          if (Number.isInteger(at)) owners.set(at, current);
        }
        return owners;
      };
      const last = SCENES.length - 1;
      const down = walk(0, last, 0.01);
      const up = walk(last, 0, -0.01);
      for (let j = 0; j <= last; j++) {
        expect(up.get(j), `resting on ${SCENES[j]?.id}`).toBe(down.get(j));
        if (gl[j]) expect(down.get(j), `resting on ${SCENES[j]?.id}`).toBe(j);
      }
    });
  }
});
