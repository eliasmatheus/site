/**
 * Small helpers for blockouts: a canvas label as a texture, and the position of a knot.
 *
 * Owner: Opus. Stages that outgrow their blockout stop using these.
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import { KNOTS } from '../flight/route';

/** Where the astronaut is at a knot (flight/route.ts), plus an offset. */
export function at(id: string, dx = 0, dy = 0, dz = 0): THREE.Vector3 {
  const k = KNOTS[knotIndex(id)];
  const p = k?.at ?? [0, 0, 0];
  return new THREE.Vector3(p[0] + dx, p[1] + dy, p[2] + dz);
}

/** A texture with lines of text, for a sign, a card or a table. */
export function textTexture(
  lines: string[],
  o: { w?: number; h?: number; bg?: string; fg?: string; px?: number; border?: string } = {},
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = o.w ?? 512;
  c.height = o.h ?? 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = o.bg ?? 'rgba(6, 12, 20, 0.85)';
    ctx.fillRect(0, 0, c.width, c.height);
    if (o.border) {
      ctx.strokeStyle = o.border;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
    }
    const px = o.px ?? 34;
    ctx.font = `500 ${px}px "Space Grotesk Variable", system-ui, sans-serif`;
    ctx.fillStyle = o.fg ?? '#eef2f6';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => ctx.fillText(l, 24, 24 + i * px * 1.3));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Near a knot (in knots), for hiding a stage far from the flight. */
export function near(k: number, id: string, before: number, after: number): boolean {
  const i = knotIndex(id);
  return k > i - before && k < i + after;
}
