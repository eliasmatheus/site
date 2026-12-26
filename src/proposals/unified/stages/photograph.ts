/**
 * The photograph, only when asked (final script): the trip no longer stops for it. At the end,
 * *Keep the photo* copies the very frame on screen, once, with what a film camera would burn into
 * it (the date stamp in the corner, the visitor's own exposure time in the margin), and hands it
 * over as a file. The shutter's blink and sound are the app's (core/app.ts).
 *
 * Owner: Opus. The button is in the page (src/pages/proposals/unified).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { world } from '../core/copy';
import { lang } from '../core/lang';

export const photograph: StageModule = {
  id: 'photograph',
  owner: 'opus',
  create({ renderer, mobile }) {
    const gl = renderer.domElement;
    const root = gl.closest<HTMLElement>('[data-lx]');
    const save = root?.querySelector<HTMLButtonElement>('[data-save]') ?? null;
    const born = performance.now();
    let want = false;

    const pad2 = (n: number): string => String(n).padStart(2, '0');
    const today = new Date();
    const stamp = `'${pad2(today.getFullYear() % 100)} ${pad2(today.getMonth() + 1)} ${pad2(today.getDate())}`;

    /** Copy the frame on screen into a print, with the stamp and the margin, and hand it over. */
    const take = (): void => {
      // A tall screen prints as a 4:5 portrait, cut from the middle of the frame.
      const sw = gl.width;
      const sh = gl.height > gl.width ? Math.min(gl.height, Math.round(gl.width / 0.8)) : gl.height;
      const sy = Math.round((gl.height - sh) / 2);
      const max = mobile ? 1080 : 1600;
      const k = Math.min(1, max / Math.max(sw, sh));
      const w = Math.round(sw * k);
      const h = Math.round(sh * k);
      const margin = Math.round(h * 0.09);
      const border = Math.round(w * 0.022);
      const paper = document.createElement('canvas');
      paper.width = w + border * 2;
      paper.height = h + border + margin;
      const g = paper.getContext('2d');
      if (!g) return;
      g.fillStyle = '#f4efe6';
      g.fillRect(0, 0, paper.width, paper.height);
      g.drawImage(gl, 0, sy, sw, sh, border, border, w, h);
      // The date stamp, burnt into the corner as 90s film cameras did.
      const px = Math.round(h * 0.034);
      g.font = `600 ${px}px "JetBrains Mono Variable", ui-monospace, monospace`;
      g.textAlign = 'right';
      g.textBaseline = 'alphabetic';
      g.shadowColor = 'rgba(255, 96, 30, 0.9)';
      g.shadowBlur = px * 0.5;
      g.fillStyle = '#ff8a3d';
      g.fillText(stamp, border + w - px * 1.4, border + h - px * 1.3);
      g.shadowBlur = 0;
      // The margin: whose, what, and how long the shutter was open (this visit).
      const sec = Math.floor((performance.now() - born) / 1000);
      g.font = `500 ${Math.round(margin * 0.26)}px "JetBrains Mono Variable", ui-monospace, monospace`;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = '#6d665c';
      g.fillText(
        `${world.photo[lang()]} ${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`,
        border,
        border + h + margin / 2,
      );
      paper.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'elias-matheus-long-exposure.png';
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, 'image/png');
    };

    save?.addEventListener('click', () => {
      want = true;
    });

    return {
      group: new THREE.Group(),
      update() {},
      afterRender() {
        // Copied right after the frame is drawn, while the canvas still holds it.
        if (!want) return;
        want = false;
        take();
      },
    };
  },
};
