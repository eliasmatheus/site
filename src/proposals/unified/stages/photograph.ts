/**
 * The photograph, the end of the concept. When the camera has pulled back and settled on the
 * whole trip, the shutter closes and the very frame on screen is copied, once, into a print: the
 * date stamp in its corner, the visitor's own exposure time in its margin. The world dims to a
 * darkroom and the print develops out of white paper. The visitor can keep it. Scrolling back
 * lets the print go and the trip resumes.
 *
 * Owner: Opus. The print's markup and look are in the page (src/pages/proposals/unified).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';

/** How long the print takes to come up, seconds (matches the page's animation). */
const DEVELOP = 3.4;

export const photograph: StageModule = {
  id: 'photograph',
  owner: 'opus',
  create({ renderer, mobile, reduced }) {
    const gl = renderer.domElement;
    const root = gl.closest<HTMLElement>('[data-lx]');
    const print = root?.querySelector<HTMLElement>('[data-print]') ?? null;
    const paper = root?.querySelector<HTMLCanvasElement>('[data-print-canvas]') ?? null;
    const note = root?.querySelector<HTMLElement>('[data-print-note]') ?? null;
    const save = root?.querySelector<HTMLButtonElement>('[data-save]') ?? null;
    const ctx2d = paper?.getContext('2d') ?? null;
    const kPhoto = knotIndex('photograph');
    const born = performance.now();
    /** Seconds the flight has been still at the end; the shutter waits for the camera to settle. */
    let still = 0;
    let taken = false;
    let want = false;
    let exposure = 0;

    const pad2 = (n: number): string => String(n).padStart(2, '0');
    const today = new Date();
    const stamp = `'${pad2(today.getFullYear() % 100)} ${pad2(today.getMonth() + 1)} ${pad2(today.getDate())}`;

    /** Copy the frame on screen into the print, with what a camera would print on it. */
    const take = (): void => {
      if (!paper || !ctx2d || !print) return;
      // A tall screen prints as a 4:5 portrait, cut from the middle of the frame.
      const sw = gl.width;
      const sh = gl.height > gl.width ? Math.min(gl.height, Math.round(gl.width / 0.8)) : gl.height;
      const sy = Math.round((gl.height - sh) / 2);
      const max = mobile ? 1080 : 1600;
      const k = Math.min(1, max / Math.max(sw, sh));
      const w = Math.round(sw * k);
      const h = Math.round(sh * k);
      paper.width = w;
      paper.height = h;
      ctx2d.drawImage(gl, 0, sy, sw, sh, 0, 0, w, h);
      // The date stamp, burnt into the corner as 90s film cameras did.
      const px = Math.round(h * 0.034);
      ctx2d.font = `600 ${px}px "JetBrains Mono Variable", ui-monospace, monospace`;
      ctx2d.textAlign = 'right';
      ctx2d.textBaseline = 'alphabetic';
      ctx2d.shadowColor = 'rgba(255, 96, 30, 0.9)';
      ctx2d.shadowBlur = px * 0.5;
      ctx2d.fillStyle = '#ff8a3d';
      ctx2d.fillText(stamp, w - px * 1.4, h - px * 1.3);
      ctx2d.shadowBlur = 0;
      exposure = (performance.now() - born) / 1000;
      const sec = Math.floor(exposure);
      if (note) {
        note.textContent = `Elias Matheus · Long exposure · BULB ${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
      }
      print.style.setProperty('--ratio', String(w / h));
      print.dataset['state'] = reduced ? 'done' : 'develop';
      if (!reduced)
        window.setTimeout(() => {
          if (taken && print.dataset['state'] === 'develop') print.dataset['state'] = 'done';
        }, DEVELOP * 1000);
      root?.setAttribute('data-darkroom', '');
      if (save) save.hidden = false;
    };

    const release = (): void => {
      taken = false;
      want = false;
      still = 0;
      if (print) print.dataset['state'] = 'off';
      root?.removeAttribute('data-darkroom');
      if (save) save.hidden = true;
    };

    save?.addEventListener('click', () => {
      paper?.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'elias-matheus-long-exposure.png';
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, 'image/png');
    });

    return {
      group: new THREE.Group(),
      update(f) {
        // At the photograph, and not yet on the way home to the second portrait.
        const atEnd = f.k > kPhoto - 0.004 && f.k < kPhoto + 0.25;
        if (!atEnd) {
          if (taken || want) release();
          return;
        }
        still = Math.abs(f.speed) < 0.0015 ? still + f.dt : 0;
        if (!taken && still > 0.35) want = true;
      },
      afterRender() {
        // Copied right after the frame is drawn, while the canvas still holds it.
        if (want && !taken) {
          taken = true;
          want = false;
          take();
        }
      },
    };
  },
};
