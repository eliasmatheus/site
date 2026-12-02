// The light that follows the pointer over the nebula: recent points, each fading out on its own.

export interface TrailPoint {
  /** CSS pixels from the left of the viewport. */
  x: number;
  /** CSS pixels from the top of the viewport. */
  y: number;
  /** Strength, 1 when fresh, 0 when gone. */
  s: number;
}

export const TRAIL_SIZE = 10;
/** A fresh point fades out in 2.5 s. */
export const FADE_PER_SECOND = 0.4;
/** Radius of the light around each point, in CSS pixels. */
export const LIGHT_RADIUS = 300;

/** Adds a point at the head of the trail and drops the oldest past the limit. */
export function pushPoint(trail: TrailPoint[], point: TrailPoint, size = TRAIL_SIZE): void {
  trail.unshift(point);
  if (trail.length > size) trail.length = size;
}

export function fadeTrail(trail: TrailPoint[], dt: number): void {
  for (const p of trail) p.s = Math.max(0, p.s - dt * FADE_PER_SECOND);
}

/** Moves a value toward a target, smoothly and without overshoot. `rate` is per second. */
export function easeToward(current: number, target: number, dt: number, rate: number): number {
  return current + (target - current) * (1 - Math.exp(-dt * rate));
}

/** Where the drifting light is at time t (seconds): a slow loop around the middle of the screen. */
export function wanderer(t: number, width: number, height: number): { x: number; y: number } {
  const k = t * 0.12;
  return {
    x: width * (0.55 + 0.3 * Math.sin(k * 1.3)),
    y: height * (0.45 + 0.3 * Math.sin(k * 0.9 + 1)),
  };
}

/** Points still bright enough to show. */
export function visibleSpots(trail: readonly TrailPoint[]): TrailPoint[] {
  return trail.filter((p) => p.s > 0.01);
}

/** The soft spots are drawn this many times smaller, then enlarged: they have no detail. */
export const MASK_SHRINK = 4;

/**
 * What the light looks like this frame: equal keys draw the same picture, so the canvas is only
 * redrawn when the key changes. Spots are rounded to a CSS pixel and a hundredth of their
 * strength (a 300 px soft light moving less than that is invisible); `pan`, the nebula's pan
 * in CSS pixels, stays exact so the lit copy never slides off the painting under it.
 */
export function lightKey(spots: readonly TrailPoint[], pan: number): string {
  if (!spots.length) return '';
  const parts = spots.map((p) => `${Math.round(p.x)},${Math.round(p.y)},${p.s.toFixed(2)}`);
  return `${pan.toFixed(1)}|${parts.join(';')}`;
}

/**
 * Draws the light: the nebula at full strength, seen through one soft spot per point.
 * `ctx` covers the screen at `scale` canvas pixels per CSS pixel, the same density as the
 * nebula painting `source`, which is panned `pan` CSS pixels to the left. The spots go into
 * `mask`, a canvas MASK_SHRINK times smaller, so a frame costs two copies of the screen
 * instead of a dozen full-size gradients.
 */
export function drawLight(
  ctx: CanvasRenderingContext2D,
  mask: CanvasRenderingContext2D,
  source: CanvasImageSource,
  spots: readonly TrailPoint[],
  pan: number,
  scale: number,
): void {
  const { width, height } = ctx.canvas;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  if (!spots.length) return;
  const k = scale / MASK_SHRINK;
  const mw = Math.ceil(width / MASK_SHRINK);
  const mh = Math.ceil(height / MASK_SHRINK);
  if (mask.canvas.width !== mw || mask.canvas.height !== mh) {
    mask.canvas.width = mw;
    mask.canvas.height = mh;
  }
  mask.clearRect(0, 0, mw, mh);
  const r = LIGHT_RADIUS * k;
  for (const p of spots) {
    const x = p.x * k;
    const y = p.y * k;
    const g = mask.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgb(0 0 0 / ${p.s.toFixed(3)})`);
    g.addColorStop(0.4, `rgb(0 0 0 / ${(p.s * 0.45).toFixed(3)})`);
    g.addColorStop(1, 'rgb(0 0 0 / 0)');
    mask.fillStyle = g;
    mask.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.drawImage(mask.canvas, 0, 0, mw * MASK_SHRINK, mh * MASK_SHRINK);
  // Keep the painting only where the spots are.
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(source, Math.round(pan * scale), 0, width, height, 0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';
}
