/**
 * The ship, drawn small and simple: an original crewed ship, a ring that turns to give its
 * crew gravity (the old rotating-wheel idea), four spokes to a hub, and a spine through the
 * hub with the drive at one end. Seen a little edge-on, lit from the Sun's side.
 *
 * One drawing for every shot it is in (the Earth departure and the ringed planet), so it is
 * the same ship at the same small size from one scene to the next.
 */
export interface ShipLook {
  /** How far the ring has turned (radians): the spokes go round with it. */
  spin?: number;
  /** The ring seen edge-on (0) to face-on (1). */
  tilt?: number;
  /** The whole ship turned on the screen (radians, clockwise). */
  roll?: number;
  /** The drive's light: its colour (r, g, b, 0 to 255), its strength (0 to 1). */
  drive?: { rgb: readonly [number, number, number]; glow: number };
  /**
   * Close enough to read its parts (keyframe 05b): a longer spine past the ring, the drive
   * module at its end and a short calm flame out of it, along the spine.
   */
  detail?: boolean;
}

const COLD_DRIVE = { rgb: [170, 200, 255] as const, glow: 0 };

export function drawShip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  lx: number,
  ly: number,
  look: ShipLook = {},
): void {
  if (r < 0.5) return;
  const lit = Math.hypot(lx, ly) > 1e-3 ? Math.atan2(-ly, lx) : 0;
  const tilt = look.tilt ?? 0.55;
  const spin = look.spin ?? 0;
  const drive = look.drive ?? COLD_DRIVE;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(look.roll ?? -0.2);
  const shade = (a: number): string => {
    const k = 0.45 + 0.55 * Math.max(0, Math.cos(a - lit));
    const v = Math.round(110 + 135 * k);
    return `rgb(${v},${v - 4},${v - 12})`;
  };
  if (look.detail) {
    drawDetail(ctx, r, tilt, spin, drive, shade, lit);
    ctx.restore();
    return;
  }
  // The drive's glow, soft and small: a calm burn, no plume.
  if (drive.glow > 0) {
    const gr = Math.max(3, r * 1.1);
    const g = ctx.createRadialGradient(0, r * 0.8, 0, 0, r * 0.8, gr);
    const [cr, cg, cb] = drive.rgb;
    g.addColorStop(0, `rgba(${cr},${cg},${cb},${0.9 * drive.glow})`);
    g.addColorStop(0.25, `rgba(${cr},${cg},${cb},${0.35 * drive.glow})`);
    g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, r * 0.8, gr, 0, Math.PI * 2);
    ctx.fill();
  }
  // The spine, through the hub, the drive glowing faintly at its far end.
  ctx.strokeStyle = 'rgb(150,148,142)';
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.lineTo(0, r * 0.75);
  ctx.stroke();
  const [dr, dg, db] = drive.rgb;
  ctx.fillStyle = `rgba(${dr},${dg},${db},${drive.glow > 0 ? 0.95 : 0.55})`;
  ctx.beginPath();
  ctx.arc(0, r * 0.8, Math.max(0.6, r * 0.09), 0, Math.PI * 2);
  ctx.fill();
  // Four spokes.
  ctx.lineWidth = Math.max(0.5, r * 0.05);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4 + spin;
    ctx.strokeStyle = shade(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9 * tilt);
    ctx.stroke();
  }
  // The ring, a continuous band, in segments so the lit side is brighter.
  ctx.lineWidth = Math.max(0.8, r * 0.16);
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 1.05) / 24) * Math.PI * 2;
    ctx.strokeStyle = shade((a0 + a1) / 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * tilt, 0, a0, a1);
    ctx.stroke();
  }
  // The hub.
  ctx.fillStyle = shade(lit);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.8, r * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * The ship close up (keyframe 05b), in its own frame: the spine along +y, the drive at that
 * end. A thick ring, four spokes, the hub, the spine running out past the ring to the drive
 * module, a nozzle and a short flame.
 */
function drawDetail(
  ctx: CanvasRenderingContext2D,
  r: number,
  tilt: number,
  spin: number,
  drive: { rgb: readonly [number, number, number]; glow: number },
  shade: (a: number) => string,
  lit: number,
): void {
  const [cr, cg, cb] = drive.rgb;
  // The flame first, under the module: a short warm tongue along the spine, white at the root.
  if (drive.glow > 0) {
    const y0 = r * 1.42;
    const len = r * (0.75 + 0.25 * drive.glow);
    const flame = ctx.createLinearGradient(0, y0, 0, y0 + len);
    flame.addColorStop(0, `rgba(255,250,235,${0.95 * drive.glow})`);
    flame.addColorStop(0.3, `rgba(${cr},${cg},${cb},${0.75 * drive.glow})`);
    flame.addColorStop(1, `rgba(${cr},${Math.round(cg * 0.7)},${Math.round(cb * 0.5)},0)`);
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-r * 0.09, y0);
    ctx.quadraticCurveTo(0, y0 + len * 1.15, r * 0.09, y0);
    ctx.closePath();
    ctx.fill();
    const halo = ctx.createRadialGradient(0, y0, 0, 0, y0, r * 0.6);
    halo.addColorStop(0, `rgba(${cr},${cg},${cb},${0.55 * drive.glow})`);
    halo.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, y0, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The spine, from a short nose through the hub to the module.
  ctx.strokeStyle = 'rgb(160,158,152)';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.45);
  ctx.lineTo(0, r * 1.05);
  ctx.stroke();
  // The ring's far half, behind the hub and the spine's near end.
  const band = Math.max(1.2, r * 0.22);
  const ring = (from: number, to: number): void => {
    ctx.lineWidth = band;
    for (let i = 0; i < 24; i++) {
      const a0 = from + ((to - from) * i) / 24;
      const a1 = from + ((to - from) * (i + 1.05)) / 24;
      ctx.strokeStyle = shade((a0 + a1) / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * tilt, 0, a0, a1);
      ctx.stroke();
    }
    // A darker inner edge gives the band some thickness.
    ctx.lineWidth = Math.max(0.5, band * 0.25);
    ctx.strokeStyle = 'rgba(40,42,48,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r - band * 0.45, (r - band * 0.45) * tilt, 0, from, to);
    ctx.stroke();
  };
  ring(Math.PI, Math.PI * 2);
  ctx.lineWidth = Math.max(0.6, r * 0.06);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4 + spin;
    ctx.strokeStyle = shade(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9 * tilt);
    ctx.stroke();
  }
  ctx.fillStyle = shade(lit);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1, r * 0.2), 0, Math.PI * 2);
  ctx.fill();
  ring(0, Math.PI);
  // The drive module and its nozzle, lit from the Sun's side.
  const mw = r * 0.36;
  const mh = r * 0.34;
  const body = ctx.createLinearGradient(-mw / 2, 0, mw / 2, 0);
  body.addColorStop(0, shade(lit + Math.PI));
  body.addColorStop(1, shade(lit));
  ctx.fillStyle = body;
  ctx.fillRect(-mw / 2, r * 0.98, mw, mh);
  ctx.fillStyle = 'rgb(70,70,74)';
  ctx.beginPath();
  ctx.moveTo(-mw * 0.32, r * 0.98 + mh);
  ctx.lineTo(mw * 0.32, r * 0.98 + mh);
  ctx.lineTo(mw * 0.22, r * 1.42);
  ctx.lineTo(-mw * 0.22, r * 1.42);
  ctx.closePath();
  ctx.fill();
}
