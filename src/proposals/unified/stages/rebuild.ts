/**
 * Inside and out, 2021 to 2026: the first job. He comes down through the clouds on purpose to a
 * footbridge being rebuilt while people walk on it (stages/bridge.ts): one product rebuilt in
 * production. Inside / Outside (G) turns the walking surface to glass over the cross beams being
 * changed under the walkers; pointing at the deck (or tapping it) lights the load's way from there
 * to the rock, in the church's light (stages/bridge-load.ts). The tests are the load it proves:
 * 0 -> 2,960 tests stays up in the sky in both views, underlined once when the light reaches the
 * rock. The other audited metrics come in one at a time on the approaches, beside the deck.
 *
 * Owner: Opus (terço do meio, código); the pins and Inside / Outside were Neon's (round 2).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex, worldOutAt } from '../core/journey';
import { BRIDGE, bridgeX } from '../flight/route';
import {
  isInsideOutsideActive,
  mountInsideOutsideControl,
  updateInsideOutside,
} from './inside-outside';
import { createBridge, deckPoint } from './bridge';
import { createBridgeLoad } from './bridge-load';
import { createLoadKeys } from './load-keys';
import { world } from '../core/copy';
import { lang, onLang } from '../core/lang';
import type { Locale } from '../../../i18n/locales';

interface MetricPin {
  /** Its words, in every language: core/copy.ts, world.metrics. */
  id: keyof typeof world.metrics;
  /** Where it stands beside the deck: z, and height over the sea (west of the deck). */
  at: readonly [number, number];
  window: readonly [number, number, number, number];
}

/** Audited August 2026 metrics only (docs/conteudo-e-privacidade.md). */
const METRIC_PINS: readonly MetricPin[] = [
  {
    id: 'bundle',
    at: [-336, 15],
    window: [0.04, 0.09, 0.21, 0.29],
  },
  {
    id: 'tests',
    at: [-372, 26],
    window: [0.3, 0.38, 0.7, 0.8],
  },
  {
    id: 'upgrade',
    at: [-404, 16],
    window: [0.76, 0.82, 0.96, 1.04],
  },
  {
    id: 'ai-docs',
    at: [-430, 30],
    window: [1.02, 1.08, 1.2, 1.28],
  },
];

function mountPinsDom(): Map<string, HTMLElement> {
  const map = new Map<string, HTMLElement>();
  if (typeof document === 'undefined') return map;

  const existing = document.querySelector<HTMLElement>('[data-neon-pins]');
  if (existing) existing.remove();

  const styleId = 'lx-neon-pins-style';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .lx-pins-layer {
        position: fixed;
        inset: 0;
        z-index: 8;
        pointer-events: none;
      }
      .lx-metric-pin {
        position: absolute;
        top: 0;
        left: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        opacity: 0;
        will-change: transform, opacity;
        transition: opacity 0.22s ease;
      }
      .lx-pin-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: #ff8045;
        box-shadow: 0 0 12px rgba(255, 107, 43, 0.9);
        flex-shrink: 0;
      }
      .lx-pin-stem {
        width: 20px;
        height: 1px;
        background: linear-gradient(to right, rgba(81, 228, 220, 0.85), rgba(255, 247, 237, 0.22));
        flex-shrink: 0;
      }
      .lx-pin-card {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 7px 12px;
        border-radius: 10px;
        border: 1px solid rgba(81, 228, 220, 0.32);
        background: rgba(7, 19, 32, 0.72);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
      }
      .lx-pin-value {
        font-family: var(--font-mono, ui-monospace, monospace);
        font-size: 13px;
        font-weight: 600;
        color: #fff7ed;
        white-space: nowrap;
      }
      .lx-pin-label {
        font-family: var(--font-sans, system-ui, sans-serif);
        font-size: 12px;
        color: rgba(220, 236, 248, 0.82);
        white-space: nowrap;
      }
      @media (max-width: 767px) {
        .lx-pins-layer {
          top: calc(env(safe-area-inset-top, 0px) + 92px);
          left: 14px;
          right: 14px;
          bottom: auto;
          display: flex;
          flex-direction: column;
          gap: 5px;
          align-items: flex-start;
        }
        .lx-metric-pin {
          position: relative;
          transform: none !important;
        }
        .lx-pin-stem {
          display: none;
        }
        .lx-pin-card {
          padding: 4px 9px;
        }
        .lx-pin-value {
          font-size: 13px;
        }
        .lx-pin-label {
          font-size: 12px;
          white-space: normal;
        }
      }
    `;
    document.head.appendChild(style);
  }

  const host = document.querySelector<HTMLElement>('[data-lx]') ?? document.body;
  const layer = document.createElement('div');
  layer.className = 'lx-pins-layer';
  layer.setAttribute('data-neon-pins', '');
  layer.setAttribute('aria-label', world.metricsLabel[lang()]);

  for (const pin of METRIC_PINS) {
    const el = document.createElement('div');
    el.className = 'lx-metric-pin';
    el.innerHTML =
      '<span class="lx-pin-dot" aria-hidden="true"></span>' +
      '<span class="lx-pin-stem" aria-hidden="true"></span>' +
      '<div class="lx-pin-card"><strong class="lx-pin-value"></strong><span class="lx-pin-label"></span></div>';
    layer.appendChild(el);
    map.set(pin.id, el);
  }

  host.appendChild(layer);
  fillPins(map, lang());
  return map;
}

/** The pins' words in `locale` (again when the language changes in flight). */
function fillPins(map: Map<string, HTMLElement>, locale: Locale): void {
  for (const [id, el] of map) {
    const m = world.metrics[id as MetricPin['id']];
    const value = el.querySelector('.lx-pin-value');
    const label = el.querySelector('.lx-pin-label');
    if (value) value.textContent = m.value[locale];
    if (label) label.textContent = m.label[locale];
  }
  document
    .querySelector('[data-neon-pins]')
    ?.setAttribute('aria-label', world.metricsLabel[locale]);
}

/** The tests, written large in the sky over the bridge (both views). */
function mountTestsDom(): {
  root: HTMLElement;
  fill(locale: Locale): void;
  flash(): void;
  remove(): void;
} | null {
  if (typeof document === 'undefined') return null;
  document.querySelector('[data-bridge-tests]')?.remove();
  const styleId = 'lx-bridge-tests-style';
  if (!document.getElementById(styleId)) {
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      .lx-tests {
        position: fixed;
        top: clamp(64px, 9vh, 96px);
        right: calc(clamp(16px, 2.6vw, 36px) + 190px);
        z-index: 8;
        pointer-events: none;
        text-align: right;
        color: #f4f1ec;
        opacity: 0;
        transition: opacity 0.3s ease;
        text-shadow: 0 1px 18px rgba(4, 8, 18, 0.55);
      }
      .lx-tests-value {
        position: relative;
        display: inline-block;
        font: 400 clamp(40px, 4.6vw, 70px) / 1 'Fraunces Variable', Georgia, serif;
        letter-spacing: -0.02em;
      }
      .lx-tests-value em {
        font-style: italic;
        font-weight: 300;
      }
      .lx-tests-value::after {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        bottom: -6px;
        height: 2px;
        background: #ff6b2b;
        box-shadow: 0 0 12px rgba(255, 107, 43, 0.8);
        transform: scaleX(0);
        transform-origin: left;
        opacity: 0;
      }
      .lx-tests[data-flash] .lx-tests-value::after {
        animation: lx-tests-flash 1.6s ease-out;
      }
      @keyframes lx-tests-flash {
        0% { transform: scaleX(0); opacity: 1; }
        45% { transform: scaleX(1); opacity: 1; }
        100% { transform: scaleX(1); opacity: 0; }
      }
      .lx-tests-label {
        margin-top: 10px;
        font: 400 clamp(14px, 1.25vw, 19px) / 1.3 var(--font-sans, system-ui, sans-serif);
        color: rgba(238, 242, 246, 0.86);
      }
      @media (max-width: 767px) {
        .lx-tests {
          top: calc(env(safe-area-inset-top, 0px) + 112px);
          left: 16px;
          right: 16px;
          text-align: center;
        }
        .lx-tests-value {
          font-size: 42px;
        }
        .lx-tests-label {
          margin-top: 6px;
          font-size: 14px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .lx-tests[data-flash] .lx-tests-value::after {
          animation: none;
        }
      }
    `;
    document.head.appendChild(style);
  }
  const host = document.querySelector<HTMLElement>('[data-lx]') ?? document.body;
  const root = document.createElement('div');
  root.className = 'lx-tests';
  root.setAttribute('data-bridge-tests', '');
  root.setAttribute('aria-hidden', 'true');
  // The audited value (METRIC_PINS, tests), typeset: the arrow and the word in italics.
  const fill = (locale: Locale): void => {
    const [n, word] = world.testsFlash[locale];
    // Trusted markup from core/copy.ts: an arrow entity and the word in italics.
    root.innerHTML =
      `<div class="lx-tests-value">${n} <em>${word}</em></div>` +
      `<div class="lx-tests-label">${world.metrics.tests.label[locale]}</div>`;
  };
  fill(lang());
  host.appendChild(root);
  let timer = 0;
  return {
    root,
    fill,
    flash() {
      root.removeAttribute('data-flash');
      void root.offsetWidth;
      root.setAttribute('data-flash', '');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => root.removeAttribute('data-flash'), 1700);
    },
    remove() {
      root.remove();
    },
  };
}

export const rebuild: StageModule = {
  id: 'rebuild',
  owner: 'opus',
  create(ctx) {
    const { mobile, reduced } = ctx;
    const group = new THREE.Group();
    mountInsideOutsideControl();
    const pinEls = mountPinsDom();
    const tests = mountTestsDom();
    const stopLang = onLang((l) => {
      fillPins(pinEls, l);
      tests?.fill(l);
    });
    const bridge = createBridge(mobile);
    group.add(bridge.group);
    const load = createBridgeLoad();
    group.add(load.object);

    const kTest = knotIndex('test');
    const kIn = knotIndex('rebuildIn');
    const kMid = knotIndex('rebuild');
    const kOut = knotIndex('rebuildOut');

    const pinWorlds = METRIC_PINS.map((pin) => deckPoint(-9, pin.at[1], pin.at[0]));
    const projVec = new THREE.Vector3();

    // The swap of the cross beams runs while the glass is open, from the beams under where he
    // arrives to the far foot of the arch, and stays done once done.
    // The swap follows one walker (the frames: under the same person, slowly enough to see): the
    // beam under their feet is being changed, the ones behind them are new, the ones ahead old.
    // Each beam takes about five seconds, the time they take to walk over two and a half.
    const SPAN = 2.4;
    const beamAt = (z: number): number => (BRIDGE.zNear - 1.25 - z) / 2.5;
    let focus = -1;
    let front = 0;
    let swapShown = -1;
    let wasInside = false;
    let focusAt = -1;

    // The load's way: a first pulse on its own from under a walker (it teaches the gesture), then
    // from wherever the pointer or a finger is on the deck, held a moment after it leaves.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BRIDGE.deckY);
    const hit = new THREE.Vector3();
    const walker = new THREE.Vector3();
    let picked: { z: number; r: number } | null = null;
    let pickedUntil = 0;
    let autoAt = -1;
    let shownKey = '';
    let loadOn = 0;
    let lastInside = false;
    // From the keyboard (L, stages/load-keys.ts): from the deck by the near foot of the arch,
    // under its crown, and by its far foot, on either side of the walkway.
    const KEYED: readonly { z: number; r: number }[] = [
      { z: BRIDGE.archNear - 8, r: 1.5 },
      { z: (BRIDGE.archNear + BRIDGE.archFar) / 2, r: -1.5 },
      { z: BRIDGE.archFar + 8, r: 1.5 },
    ];
    const keys = createLoadKeys(KEYED.length);

    return {
      group,
      update(f) {
        // Inside / Outside belongs to its stop: it unlocks on the way into Inside and out and is
        // locked again (the view back to normal, the button gone) once the flight leaves it, on
        // either side, by scroll or by a jump.
        const canUnlock = f.k >= kIn + 0.24 && f.k < kOut + 0.35;
        updateInsideOutside({
          dt: f.dt,
          time: f.time,
          origin: f.body,
          canUnlock,
          reduced,
          blueprint: false,
        });
        const inside = isInsideOutsideActive();
        const glass = inside ? 1 : 0;

        // Seen from the descent (through the clouds) until he is over the crown and away; once
        // he is through the tunnel it is never seen again.
        // It dissolves with the sea as the weave closes into the tunnel (core/journey.ts,
        // worldOutAt), and is gone before the disk shows at the tunnel's mouth.
        const out = worldOutAt(f.k);
        bridge.dissolve.amount.value = out;
        bridge.dissolve.tint.value.copy(f.fogColor);
        const visible = f.k > kTest + 0.35 && out < 0.999;
        group.visible = visible;
        const live = document.querySelector<HTMLElement>('[data-lx]')?.dataset['state'] === 'live';
        if (!visible) {
          if (tests) tests.root.style.opacity = '0';
          for (const el of pinEls.values()) el.style.opacity = '0';
          picked = null;
          return;
        }
        bridge.update(f.time, reduced);

        // The glass: the walking surface clears over the beams (eased; at once with reduced motion).
        const target = 1 - 0.86 * glass;
        const o = bridge.surface.opacity;
        bridge.surface.opacity = reduced ? target : o + (target - o) * Math.min(1, f.dt * 5);
        bridge.surface.depthWrite = bridge.surface.opacity > 0.95;
        if (inside && !wasInside) {
          // Opening the glass picks the walker going away from him nearest the middle of the
          // frame, and the work starts under their feet.
          let bestD = Infinity;
          bridge.walkers.forEach((w, i) => {
            if (w.dir > 0) return;
            bridge.walkerAt(i, f.time, walker);
            const d = Math.abs(walker.z + 366);
            if (d < bestD && walker.z < -350) {
              bestD = d;
              focus = i;
            }
          });
          if (focus >= 0) {
            bridge.walkerAt(focus, f.time, walker);
            front = beamAt(walker.z) + 0.5;
          }
        }
        wasInside = inside;
        if (inside && focus >= 0) {
          bridge.walkerAt(focus, reduced ? 0 : f.time, walker);
          front = Math.max(front, beamAt(walker.z) + 0.5 * SPAN + 0.2);
        }
        if (Math.abs(front - swapShown) > 0.004) {
          bridge.swap(front, SPAN);
          swapShown = front;
        }

        // The load's way, only while the stop is there to be read.
        const near = f.k > kMid - 0.45 && f.k < kOut + 0.1;
        if (near && f.pointer.active > 0.15 && f.pointer.ray.intersectPlane(plane, hit)) {
          const r = hit.x - bridgeX(hit.z);
          if (hit.z < BRIDGE.zNear && hit.z > BRIDGE.zFar && Math.abs(r) < BRIDGE.width / 2 + 0.4) {
            picked = { z: hit.z, r: THREE.MathUtils.clamp(r, -2.6, 2.6) };
            keys.clear();
            pickedUntil = f.time + (f.camera.aspect < 1 ? 2.8 : 1.4);
          }
        }
        if (picked && (f.time > pickedUntil || !near)) picked = null;
        keys.active = near;
        let want: { z: number; r: number } | null = picked ?? KEYED[keys.choice] ?? null;
        if (!want && near && inside && focus >= 0) {
          // With the glass open the load's way starts under the walker the work follows (where
          // they were a moment ago: the light runs its whole way before it starts again).
          if (focusAt < 0 || f.time - focusAt > 5) focusAt = f.time;
          bridge.walkerAt(focus, reduced ? 0 : focusAt, walker);
          want = { z: walker.z, r: walker.x - bridgeX(walker.z) };
        }
        if (!want && near) {
          // On its own: under the walker nearest the middle of the span, a new one every 7 s.
          if (autoAt < 0 || f.time - autoAt > 7) autoAt = f.time;
          let best = 0;
          let bestD = Infinity;
          bridge.walkers.forEach((_, i) => {
            bridge.walkerAt(i, reduced ? 0 : autoAt, walker);
            const d = Math.abs(walker.z + 392);
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          });
          bridge.walkerAt(best, reduced ? 0 : autoAt, walker);
          want = { z: walker.z, r: walker.x - bridgeX(walker.z) };
        }
        if (!near) autoAt = -1;
        if (want) {
          const key = `${Math.round(want.z / 2)}:${Math.round(want.r)}:${inside}`;
          if (key !== shownKey || inside !== lastInside) {
            shownKey = key;
            load.show(want.z, want.r, inside);
          }
        }
        lastInside = inside;
        loadOn += ((want ? 1 : 0) - loadOn) * Math.min(1, f.dt * 6);
        if (load.update(f.dt, f.time, loadOn, reduced) && tests) tests.flash();

        const progress = THREE.MathUtils.clamp((f.k - kIn) / Math.max(0.01, kOut - kIn), -0.5, 1.5);
        if (tests) {
          const t = live
            ? THREE.MathUtils.smoothstep(progress, 0.36, 0.44) *
              (1 - THREE.MathUtils.smoothstep(progress, 0.63, 0.72))
            : 0;
          tests.root.style.opacity = t.toFixed(3);
        }
        const w = window.innerWidth;
        const h = window.innerHeight;
        const narrow = w < 768;
        for (let i = 0; i < METRIC_PINS.length; i++) {
          const pin = METRIC_PINS[i];
          const el = pin ? pinEls.get(pin.id) : undefined;
          const anchor = pinWorlds[i];
          if (!pin || !el || !anchor) continue;
          // The tests have the sky to themselves (above).
          if (pin.id === 'tests') {
            el.style.opacity = '0';
            continue;
          }
          const [a, b, c, d] = pin.window;
          const vis = live
            ? THREE.MathUtils.smoothstep(progress, a, b) *
              (1 - THREE.MathUtils.smoothstep(progress, c, d))
            : 0;
          if (vis < 0.02) {
            el.style.opacity = '0';
            continue;
          }
          el.style.opacity = vis.toFixed(3);
          if (narrow) {
            el.style.transform = '';
            continue;
          }
          projVec.copy(anchor).project(f.camera);
          if (projVec.z > 1) {
            el.style.opacity = '0';
            continue;
          }
          const sx = Math.max(250, Math.min(w - 390, (projVec.x * 0.5 + 0.5) * w));
          const sy = Math.max(126, Math.min(h - 400, (-projVec.y * 0.5 + 0.5) * h));
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
      },
      dispose() {
        stopLang();
        keys.dispose();
        tests?.remove();
      },
    };
  },
};
