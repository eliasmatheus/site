/**
 * Inside and out, 2021 to 2026: the first job. He comes down through the clouds on purpose to a
 * footbridge being rebuilt while people walk on it (stages/bridge.ts): one product rebuilt in
 * production. The audited metrics come in one at a time beside the deck.
 *
 * Owner: Opus (terço do meio, código); the pins and Inside / Outside were Neon's (round 2).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { BRIDGE } from '../flight/route';
import { mountInsideOutsideControl, updateInsideOutside } from './inside-outside';
import { createBridge, deckPoint } from './bridge';

interface MetricPin {
  id: string;
  value: string;
  label: string;
  /** Where it stands beside the deck: z, and height over the sea (west of the deck). */
  at: readonly [number, number];
  window: readonly [number, number, number, number];
}

/** Audited August 2026 metrics only (docs/conteudo-e-privacidade.md). */
const METRIC_PINS: readonly MetricPin[] = [
  {
    id: 'bundle',
    value: '1.22 MB -> 81 kB',
    label: 'Initial transfer, 93% smaller',
    at: [-336, 15],
    window: [0.05, 0.18, 0.44, 0.54],
  },
  {
    id: 'tests',
    value: '0 -> 2,960 tests',
    label: '66.4% line coverage, under a minute',
    at: [-372, 26],
    window: [0.22, 0.34, 0.72, 0.84],
  },
  {
    id: 'upgrade',
    value: 'v8 -> v22 live',
    label: '4,686 commits, 4 button systems to 1',
    at: [-404, 16],
    window: [0.4, 0.5, 0.86, 0.98],
  },
  {
    id: 'ai-docs',
    value: '26 docs, 12 rules',
    label: 'Maintained alongside AI agents',
    at: [-430, 30],
    window: [0.58, 0.7, 0.96, 1.06],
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
        background: #51e4dc;
        box-shadow: 0 0 12px rgba(81, 228, 220, 0.9);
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
  layer.setAttribute('aria-label', 'Audited engineering metrics');

  for (const pin of METRIC_PINS) {
    const el = document.createElement('div');
    el.className = 'lx-metric-pin';
    el.innerHTML =
      '<span class="lx-pin-dot" aria-hidden="true"></span>' +
      '<span class="lx-pin-stem" aria-hidden="true"></span>' +
      `<div class="lx-pin-card"><strong class="lx-pin-value">${pin.value}</strong><span class="lx-pin-label">${pin.label}</span></div>`;
    layer.appendChild(el);
    map.set(pin.id, el);
  }

  host.appendChild(layer);
  return map;
}

export const rebuild: StageModule = {
  id: 'rebuild',
  owner: 'opus',
  create(ctx) {
    const { mobile, reduced } = ctx;
    const group = new THREE.Group();
    mountInsideOutsideControl();
    const pinEls = mountPinsDom();
    const bridge = createBridge(mobile);
    group.add(bridge.group);

    const kTest = knotIndex('test');
    const kIn = knotIndex('rebuildIn');
    const kOut = knotIndex('rebuildOut');
    const kThread = knotIndex('thread');

    const pinWorlds = METRIC_PINS.map((pin) => deckPoint(-9, pin.at[1], pin.at[0]));
    const projVec = new THREE.Vector3();
    void BRIDGE;

    return {
      group,
      update(f) {
        // Inside / Outside belongs to its stop: it unlocks on the way into Inside and out and is
        // locked again (the view back to normal, the button gone) once the flight leaves it, on
        // either side, by scroll or by a jump.
        const canUnlock = f.k >= kIn - 0.35 && f.k < kOut + 0.35;
        updateInsideOutside({
          dt: f.dt,
          time: f.time,
          origin: f.body,
          canUnlock,
          reduced,
        });

        // Seen from the descent (through the clouds) until he is over the crown and away; once
        // he is through the tunnel it is never seen again.
        const visible = f.k > kTest + 0.35 && f.k < kThread + 1.2;
        group.visible = visible;
        if (visible) bridge.update(f.time, reduced);

        const progress = THREE.MathUtils.clamp((f.k - kIn) / Math.max(0.01, kOut - kIn), -0.3, 1.3);
        const w = window.innerWidth;
        const h = window.innerHeight;
        const narrow = w < 768;
        const live = document.querySelector<HTMLElement>('[data-lx]')?.dataset['state'] === 'live';
        for (let i = 0; i < METRIC_PINS.length; i++) {
          const pin = METRIC_PINS[i];
          const el = pin ? pinEls.get(pin.id) : undefined;
          const anchor = pinWorlds[i];
          if (!pin || !el || !anchor) continue;
          const [a, b, c, d] = pin.window;
          const vis =
            live && visible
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
    };
  },
};
