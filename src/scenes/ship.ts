/**
 * The ship, drawn small and simple: an original crewed ship, a ring that turns to give its
 * crew gravity (the old rotating-wheel idea), four spokes to a hub, and a spine through the
 * hub with the drive at one end. Seen a little edge-on, lit from the Sun's side.
 *
 * One ship for every shot it is in (the Earth departure and the ringed planet): the same pose,
 * the same ring turning on the same clock, so it is the same ship from one scene to the next.
 * Close (keyframe 05b) it shows its parts; small against the ringed planet (06 to 08) it keeps
 * what still reads at 18 px: the spine through the hub, the lit half of the ring, the drive.
 */

/** One turn of the ring, in ms (40 s, about a third of a g at its rim). */
const RING_TURN_MS = 40000;
/** With reduced motion the ring holds still at this angle. */
const RING_REST = 0.6;

/**
 * How far the ring has turned at a frame's time (requestAnimationFrame's), the same in every
 * scene, so the ring does not jump at a cut from one to the next.
 */
export const ringPhase = (now: number, reduce = false): number =>
  reduce ? RING_REST : 2 * Math.PI * ((now / RING_TURN_MS) % 1);

/**
 * The roll that puts the bow along a motion on screen (x right, y up, any one unit), the drive
 * behind. The ship only ever moves along its own spin axis, so its roll comes from its motion,
 * never on its own. The motion is the one the visitor sees against the scenery: when the camera
 * turns, take its turn out first (saturn.ts), or the ship slides sideways past the planet.
 */
export const bowAlong = (dx: number, dy: number): number => Math.atan2(dx, dy);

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
  /**
   * Small against the ringed planet: a dark outline holds the shape over the bright rings, a thin
   * lit arc on the Sun's side, the spokes only while there is room for them, and the drive a
   * steady warm point (keyframes 06 to 08).
   */
  compact?: boolean;
  /** The light on the ring's rim, 1 in the Sun, 0.45 in a shadow. The drive never dims. */
  lit?: number;
  /** The drive's glow breathing, 0 to 1 (none with reduced motion). */
  pulse?: number;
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
  if (look.compact) {
    drawCompact(ctx, r, tilt, spin, lit - (look.roll ?? -0.2), look.lit ?? 1, look.pulse ?? 0);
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

/**
 * The ship small (06 to 08), in its own frame: the spine along +y, the drive at that end, the
 * bow at -y. Sizes in CSS px where a line must stay a pixel or two whatever the ship's size.
 * `light` is the Sun's direction in this frame (radians, canvas angles).
 */
function drawCompact(
  ctx: CanvasRenderingContext2D,
  r: number,
  tilt: number,
  spin: number,
  light: number,
  lit: number,
  pulse: number,
): void {
  const ry = r * tilt;
  const engineY = r * 1.33;
  const cream = (a: number): string => `rgba(235,220,195,${(a * lit).toFixed(3)})`;
  // The drive's halo first, under the rest: a warm point, no tail.
  const halo = 3.5;
  const g = ctx.createRadialGradient(0, engineY, 0, 0, engineY, halo);
  const glow = 0.85 + 0.15 * pulse;
  g.addColorStop(0, `rgba(255,223,166,${0.95 * glow})`);
  g.addColorStop(0.45, `rgba(240,200,140,${0.4 * glow})`);
  g.addColorStop(1, 'rgba(255,152,52,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, engineY, halo, 0, Math.PI * 2);
  ctx.fill();
  // The spine, from the bow through the hub to the drive: a dark base, a light thread on it.
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#0a0e14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, engineY);
  ctx.stroke();
  ctx.strokeStyle = `rgba(182,173,160,${(0.55 + 0.45 * lit).toFixed(3)})`;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-0.5, -r);
  ctx.lineTo(-0.5, engineY - 1);
  ctx.stroke();
  // The ring: a dark rim that holds the shape over the bright rings behind it.
  ctx.strokeStyle = '#0a0e14';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Four spokes, turning; they give way as the ship gets too small for them (10 px to 7 px).
  const room = Math.min(1, Math.max(0, (r - 7) / 3));
  if (room > 0) {
    ctx.strokeStyle = `rgba(121,119,114,${(room * (0.5 + 0.5 * lit)).toFixed(3)})`;
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 2; i++) {
      const a = spin + Math.PI / 4 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * ry);
      ctx.lineTo(-Math.cos(a) * r, -Math.sin(a) * ry);
      ctx.stroke();
    }
  }
  // The Sun's side of the ring: a thin lit arc, a third of the way round.
  ctx.strokeStyle = cream(1);
  ctx.lineWidth = 1;
  ctx.beginPath();
  // The angle on the ellipse whose point faces the light.
  const t = Math.atan2(Math.sin(light) / Math.max(tilt, 0.05), Math.cos(light));
  ctx.ellipse(0, 0, r, ry, 0, t - Math.PI / 3, t + Math.PI / 3);
  ctx.stroke();
  // Where two opposite spokes meet the rim, a brighter point each: the turn reads even when the
  // spokes are gone. They keep most of their light in the planet's shadow (the rest of the rim
  // dims to 0.45), or the turn is the first thing lost there.
  const a = spin + Math.PI / 4;
  ctx.fillStyle = `rgba(235,220,195,${(0.9 * (0.85 + 0.15 * lit)).toFixed(3)})`;
  for (const k of [0, Math.PI]) {
    ctx.beginPath();
    ctx.arc(Math.cos(a + k) * r, Math.sin(a + k) * ry, 1 - 0.1 * lit, 0, Math.PI * 2);
    ctx.fill();
  }
  // The hub, and a short block at the stern before the drive.
  ctx.fillStyle = `rgba(174,170,156,${(0.6 + 0.4 * lit).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.9, r * 0.14), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#514941';
  ctx.fillRect(-Math.max(1.2, r * 0.13), r * 0.92, Math.max(2.4, r * 0.26), r * 0.33);
  // The drive itself: a hot core, never dimmed by the shadow.
  ctx.fillStyle = '#ffda97';
  ctx.beginPath();
  ctx.arc(0, engineY, Math.min(1.4, Math.max(1, r * 0.1)), 0, Math.PI * 2);
  ctx.fill();
}
