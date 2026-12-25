/**
 * Inside / Outside (Guts View): real-time spherical GLSL blueprint scan wave centered on the
 * astronaut. Reveals structural grid coordinates, wireframe topology and internal engineering
 * lines across the second half without stopping the flight.
 *
 * Owner: Neon (round 2's signature "beautiful on the outside, elegant in the guts" layer).
 */
import * as THREE from 'three';
import { world } from '../core/copy';
import { lang, onLang } from '../core/lang';

export interface InsideOutsideUniforms {
  uGuts: { value: number };
  uGutsRadius: { value: number };
  uGutsOrigin: { value: THREE.Vector3 };
  uGutsTime: { value: number };
}

const uniforms: InsideOutsideUniforms = {
  uGuts: { value: 0 },
  uGutsRadius: { value: 0 },
  uGutsOrigin: { value: new THREE.Vector3() },
  uGutsTime: { value: 0 },
};

let active = false;
/** The view's own easing, 0 to 1 (the shader's uGuts follows it unless the blueprint is off). */
let gutsEase = 0;
let unlocked = false;
let mounted = false;
let buttonEl: HTMLButtonElement | null = null;
let styleEl: HTMLStyleElement | null = null;

function syncButton(): void {
  if (!buttonEl) return;
  buttonEl.dataset['active'] = active ? 'true' : 'false';
  buttonEl.setAttribute('aria-pressed', active ? 'true' : 'false');
  buttonEl.hidden = !unlocked;
}

export function setInsideOutsideActive(next: boolean): void {
  if (active === next) return;
  active = next;
  if (active) uniforms.uGutsRadius.value = 1.5;
  syncButton();
}

export function toggleInsideOutside(): void {
  if (!unlocked) return;
  setInsideOutsideActive(!active);
}

export function getInsideOutsideUniforms(): InsideOutsideUniforms {
  return uniforms;
}

export function isInsideOutsideActive(): boolean {
  return active;
}

/**
 * Mounts a single self-contained Inside / Outside toggle pill inside the unified HUD and
 * listens for the G / X keyboard shortcut once unlocked in Five years in flight.
 */
export function mountInsideOutsideControl(): void {
  if (mounted || typeof document === 'undefined') return;
  mounted = true;

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.textContent = `
      .lx-guts-toggle {
        position: fixed;
        top: clamp(16px, 2.6vw, 36px);
        /* Left of the header's language, Sound and Work, in their longest words (Spanish). */
        right: calc(clamp(16px, 2.6vw, 36px) + 340px);
        z-index: 12;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 36px;
        padding: 0 13px;
        border-radius: 999px;
        border: 1px solid rgba(172, 206, 229, 0.28);
        background: rgba(7, 19, 32, 0.64);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #eef2f6;
        font: 500 12px / 1 var(--font-sans, system-ui, sans-serif);
        letter-spacing: 0.01em;
        cursor: pointer;
        transition: border-color 0.25s ease, background 0.25s ease, color 0.25s ease, opacity 0.35s ease;
      }
      .lx-guts-toggle[hidden] {
        display: none !important;
      }
      .lx-guts-toggle:hover {
        border-color: rgba(255, 107, 43, 0.65);
        background: rgba(11, 22, 36, 0.8);
      }
      .lx-guts-toggle:focus-visible {
        outline: 2px solid #ff6b2b;
        outline-offset: 3px;
      }
      /* Open: the same orange as the load's way on the bridge and in the church. */
      .lx-guts-toggle[data-active='true'] {
        border-color: rgba(255, 107, 43, 0.9);
        background: rgba(40, 20, 12, 0.8);
        color: #fff4ec;
        box-shadow: 0 0 18px rgba(255, 107, 43, 0.3);
      }
      .lx-guts-diamond {
        width: 9px;
        height: 9px;
        border: 1px solid currentColor;
        transform: rotate(45deg);
        position: relative;
      }
      .lx-guts-toggle[data-active='true'] .lx-guts-diamond::after {
        content: '';
        position: absolute;
        inset: 1.5px;
        background: #ff6b2b;
      }
      .lx-guts-key {
        font-family: var(--font-mono, ui-monospace, monospace);
        font-size: 12px;
        opacity: 0.62;
      }
      @media (max-width: 767px) {
        .lx-guts-toggle {
          top: calc(env(safe-area-inset-top, 0px) + 58px);
          right: 16px;
          min-height: 44px;
          padding: 0 12px;
        }
        .lx-guts-key {
          display: none;
        }
      }
    `;
    document.head.appendChild(styleEl);
  }

  const host = document.querySelector<HTMLElement>('[data-lx]') ?? document.body;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'lx-guts-toggle';
  btn.setAttribute('data-tap', '');
  btn.setAttribute('data-guts-toggle', '');
  btn.setAttribute('aria-pressed', 'false');
  btn.hidden = true;
  btn.innerHTML =
    '<span class="lx-guts-diamond" aria-hidden="true"></span>' +
    '<span data-guts-label></span>' +
    '<span class="lx-guts-key" aria-hidden="true">G</span>';
  // Its words follow the trip's language, also when it changes in flight (core/lang.ts).
  const name = (l: ReturnType<typeof lang>): void => {
    btn.title = world.insideOutsideTitle[l];
    const label = btn.querySelector('[data-guts-label]');
    if (label) label.textContent = world.insideOutside[l];
  };
  name(lang());
  onLang(name);
  btn.addEventListener('click', () => toggleInsideOutside());
  host.appendChild(btn);
  buttonEl = btn;

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
    if (e.key === 'g' || e.key === 'G' || e.key === 'x' || e.key === 'X') {
      if (!unlocked) return;
      e.preventDefault();
      toggleInsideOutside();
    }
  });
}

/** Updates the spherical scan wave every frame from the active stage. */
export function updateInsideOutside(params: {
  dt: number;
  time: number;
  origin: THREE.Vector3;
  canUnlock: boolean;
  reduced: boolean;
  /**
   * The blueprint scan on the attached materials (default on). The bridge opens its own glass
   * instead and keeps him and the world in their real finish (terço do meio, código).
   */
  blueprint?: boolean;
}): number {
  if (unlocked !== params.canUnlock) {
    unlocked = params.canUnlock;
    if (!unlocked && active) active = false;
    syncButton();
  }

  const target = active ? 1 : 0;
  const dt = Math.min(0.05, Math.max(0.001, params.dt));
  if (params.reduced) {
    gutsEase = target;
    uniforms.uGutsRadius.value = active ? 240 : 0;
  } else {
    gutsEase += (target - gutsEase) * (1 - Math.exp(-dt * 4.8));
    if (active) {
      uniforms.uGutsRadius.value = Math.min(260, uniforms.uGutsRadius.value + dt * 135);
    } else {
      uniforms.uGutsRadius.value = Math.max(0, uniforms.uGutsRadius.value - dt * 165);
    }
  }

  uniforms.uGutsOrigin.value.copy(params.origin);
  uniforms.uGutsTime.value = params.reduced ? 1 : params.time;
  uniforms.uGuts.value = params.blueprint === false ? 0 : gutsEase;
  return gutsEase;
}

/** Injects the spherical blueprint grid & scan wave into any PBR MeshStandardMaterial. */
export function attachInsideOutside(mat: THREE.MeshStandardMaterial): void {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms['uGuts'] = uniforms.uGuts;
    shader.uniforms['uGutsRadius'] = uniforms.uGutsRadius;
    shader.uniforms['uGutsOrigin'] = uniforms.uGutsOrigin;
    shader.uniforms['uGutsTime'] = uniforms.uGutsTime;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGutsWorld;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 gutsWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gutsWp = instanceMatrix * gutsWp;
        #endif
        vGutsWorld = (modelMatrix * gutsWp).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGuts;
        uniform float uGutsRadius;
        uniform vec3 uGutsOrigin;
        uniform float uGutsTime;
        varying vec3 vGutsWorld;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uGuts > 0.002) {
          float dist = length(vGutsWorld - uGutsOrigin);
          float inside = 1.0 - smoothstep(uGutsRadius - 3.6, uGutsRadius, dist);
          float wave = exp(-pow((dist - uGutsRadius) / 1.8, 2.0));

          vec3 fwFine = max(fwidth(vGutsWorld * 0.75), vec3(0.001));
          vec3 gFine = abs(fract(vGutsWorld * 0.75 - 0.5) - 0.5) / fwFine;
          float fineLine = clamp(1.0 - min(min(gFine.x, gFine.y), gFine.z), 0.0, 1.0);

          vec3 fwMacro = max(fwidth(vGutsWorld * 0.1875), vec3(0.001));
          vec3 gMacro = abs(fract(vGutsWorld * 0.1875 - 0.5) - 0.5) / fwMacro;
          float macroLine = clamp(1.0 - min(min(gMacro.x, gMacro.y), gMacro.z), 0.0, 1.0);

          float pulse = 0.5 + 0.5 * sin(vGutsWorld.z * 0.35 + vGutsWorld.y * 0.45 - uGutsTime * 3.0);
          vec3 bpBase = gl_FragColor.rgb * 0.22 + vec3(0.014, 0.055, 0.105);
          vec3 bpInk = mix(vec3(0.32, 0.9, 0.86), vec3(1.0, 0.72, 0.32), pulse * 0.42);
          vec3 gutsCol = bpBase + bpInk * (fineLine * 0.4 + macroLine * 0.98);

          gl_FragColor.rgb = mix(gl_FragColor.rgb, gutsCol, inside * uGuts * 0.92);
          gl_FragColor.rgb += vec3(0.35, 0.92, 0.96) * wave * uGuts * 1.15;
        }
        #include <dithering_fragment>`,
      );
  };
  mat.needsUpdate = true;
}
