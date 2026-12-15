/**
 * The ejection's spray (keyframe 14, C): a bank of fine dust lit amber, sweeping from the
 * bottom left to the top right, and embers rushing past the lens. Drawn in 2D over the black,
 * from the passage's clock: the camera flies into it at the flow V; at rest only the dust
 * drifts. With reduced motion it stands still and diffuse, no streaks.
 */
import type { Spray } from './pose';

interface Mote {
  x: number;
  y: number;
  z: number;
  size: number;
  tone: number;
}

const DEPTH = 30;

const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

export interface SprayLayer {
  draw(
    g: CanvasRenderingContext2D,
    w: number,
    h: number,
    spray: Spray,
    gain: number,
    flow: number,
    fov: number,
    dt: number,
  ): void;
}

/** `fog` motes of dust and `embers` sparks (the plan's phone limits are 480 and 64). */
export function createSpray(fog: number, embers: number, still: boolean): SprayLayer {
  const rnd = seeded(1414);
  // The bank: a band rising from the bottom left to the top right, billowing.
  const band = (): Mote => {
    const t = rnd() * 2 - 1;
    const across = (rnd() + rnd() + rnd() - 1.5) * 0.55 + Math.sin(t * 5) * 0.18;
    return {
      x: t * 1.3,
      y: t * 0.5 + across,
      z: 2 + rnd() * DEPTH,
      size: 0.6 + rnd() * 1.6,
      tone: rnd(),
    };
  };
  const dust = Array.from({ length: fog }, band);
  const sparks = Array.from({ length: embers }, () => ({ ...band(), size: 0.5 + rnd() }));
  // One soft mote, drawn many times.
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const sg = sprite.getContext('2d');
  if (sg) {
    const r = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(236, 206, 150, 0.9)');
    r.addColorStop(0.4, 'rgba(206, 164, 104, 0.35)');
    r.addColorStop(1, 'rgba(160, 120, 70, 0)');
    sg.fillStyle = r;
    sg.fillRect(0, 0, 64, 64);
  }
  let clock = 0;
  return {
    draw(g, w, h, spray, gain, flow, fov, dt) {
      const k = spray.amount * gain;
      // Fewer motes on a phone, each a little denser, so the bank reads the same.
      const dense = Math.sqrt(1400 / Math.max(1, fog));
      if (k <= 0.01) return;
      const speed = still ? 0 : 1.5 + flow * 9;
      clock += still ? 0 : dt;
      const f = h / (2 * Math.tan(fov / 2));
      // Upright, the bank is drawn in to the narrower view.
      const across = Math.min(1, w / h / 1.2);
      // The bank's sweep: it climbs across the view as C plays.
      const lift = (spray.sweep - 0.5) * 1.1;
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const m of dust) {
        if (!still) {
          m.z -= dt * speed;
          if (m.z < 1) m.z += DEPTH;
        }
        const x = m.x * 9 * across + Math.sin(clock * 0.3 + m.tone * 9) * 0.3;
        const y = (m.y + lift) * 9;
        const sx = w / 2 + (x / m.z) * f;
        const sy = h / 2 - (y / m.z) * f;
        const r = (m.size * f) / m.z;
        if (sx < -r || sx > w + r || sy < -r || sy > h + r) continue;
        g.globalAlpha = Math.min(1, 0.07 * dense * k * (0.5 + m.tone) * Math.min(1, m.z / 3));
        g.drawImage(sprite, sx - r, sy - r, r * 2, r * 2);
      }
      // Embers: bright points with streaks behind them, longer the faster the flow.
      g.lineCap = 'round';
      for (const m of sparks) {
        const z0 = m.z;
        if (!still) {
          m.z -= dt * speed * 1.6;
          if (m.z < 0.6) m.z += DEPTH;
        }
        const x = m.x * 9 * across;
        const y = (m.y + lift) * 9;
        const sx = w / 2 + (x / m.z) * f;
        const sy = h / 2 - (y / m.z) * f;
        const back = still ? m.z : Math.min(DEPTH, z0 + 0.04 + flow * 0.35);
        const bx = w / 2 + (x / back) * f;
        const by = h / 2 - (y / back) * f;
        g.globalAlpha = Math.min(1, k * (0.5 + 0.5 * m.tone));
        g.strokeStyle = m.tone > 0.5 ? 'rgb(255, 214, 150)' : 'rgb(255, 176, 96)';
        g.lineWidth = Math.max(0.8, Math.min(3, (m.size * 10) / m.z));
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(sx + 0.01, sy);
        g.stroke();
      }
      g.restore();
    },
  };
}
