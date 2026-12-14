/**
 * Saturn's takes (keyframes 06 to 08): where the camera is at each point of the planet's part of
 * the departure, and where the ship is on screen. Pure functions, no DOM; controller.ts turns
 * them into the shader's uniforms and draws the ship on the 2D canvas.
 *
 * Screen units are fractions of the height from the middle of the picture, y up (as the shader
 * sees them). The targets come from the art direction plan of 13/12/2026 (Astra), given in CSS
 * px of a design screen per form: 1440 x 900 wide, 390 x 844 upright. Other sizes scale the
 * centers with the width and the height and the sizes with the smaller factor.
 */

export type V3 = [number, number, number];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: V3): V3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
export const lerp3 = (a: V3, b: V3, t: number): V3 => add(a, scale(sub(b, a), t));
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Saturn's polar radius over its equatorial radius: the planet is visibly squashed. */
export const FLAT = 0.902;

/** The camera's right and up for a forward direction, turned by a roll. */
export const basis = (fw: V3, roll: number): { rt: V3; up: V3 } => {
  const rt0 = norm(cross(fw, [0, 1, 0]));
  const up0 = cross(rt0, fw);
  return {
    rt: add(scale(rt0, Math.cos(roll)), scale(up0, Math.sin(roll))),
    up: add(scale(up0, Math.cos(roll)), scale(rt0, -Math.sin(roll))),
  };
};
export const turnY = (v: V3, a: number): V3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
};

/** A camera: where it is, where it looks (yaw round the pole, pitch up), its roll and lens. */
export interface Pose {
  pos: V3;
  yaw: number;
  pitch: number;
  roll: number;
  /** The lens: a ray at the top edge of the picture is fw + fov / 2 up. */
  fov: number;
}
export const fwOf = (yaw: number, pitch: number): V3 => [
  Math.cos(pitch) * Math.sin(yaw),
  Math.sin(pitch),
  -Math.cos(pitch) * Math.cos(yaw),
];
const yawOf = (fw: V3): number => Math.atan2(fw[0], -fw[2]);
const pitchOf = (fw: V3): number => Math.asin(clamp(fw[1], -1, 1));

/** Where a direction (from the camera) lands on screen, and whether it is in front. */
export const project = (c: Pose, d: V3): { x: number; y: number; z: number } => {
  const fw = fwOf(c.yaw, c.pitch);
  const { rt, up } = basis(fw, c.roll);
  const z = dot(d, fw);
  const k = 1 / Math.max(Math.abs(z), 1e-6) / c.fov;
  return { x: dot(d, rt) * k, y: dot(d, up) * k, z };
};
/** The ray through a point of the screen. */
export const rayAt = (c: Pose, x: number, y: number): V3 => {
  const fw = fwOf(c.yaw, c.pitch);
  const { rt, up } = basis(fw, c.roll);
  return norm(add(fw, scale(add(scale(rt, x), scale(up, y)), c.fov)));
};

/**
 * The first shot of the film's first view, kept for the sky: the camera fitted to the film's
 * frame put the Sun at (690, 148) of a 1280 x 720 still, 13° above the rings, and the turn about
 * the pole gave the Sun its real direction among the catalogue's stars. The Sun stays there:
 * the takes below are reframed around it, never the other way.
 */
const FILM = {
  dist: 6.7863,
  elev: -0.115736,
  fov: 0.7,
  aim: [-0.577455, -0.087885] as const,
  roll: -0.021219,
  /** The Sun in the still, in fractions of the height from the center (y up). */
  sun: [50 / 720, 212 / 720] as const,
};
const filmFirst = (() => {
  const pos: V3 = [0, FILM.dist * Math.sin(FILM.elev), FILM.dist * Math.cos(FILM.elev)];
  const f0 = norm(scale(pos, -1));
  const r0 = norm(cross(f0, [0, 1, 0]));
  const u0 = cross(r0, f0);
  const fw = norm(add(f0, add(scale(r0, FILM.aim[0]), scale(u0, FILM.aim[1]))));
  return { pos, fw };
})();
/** The turn about the pole that gives the Sun its real direction among the stars. */
export const SKY_TURN = (() => {
  const { rt, up } = basis(filmFirst.fw, FILM.roll);
  const sun = norm(
    add(filmFirst.fw, scale(add(scale(rt, FILM.sun[0]), scale(up, FILM.sun[1])), FILM.fov)),
  );
  // The Sun's real direction seen from Saturn (ecliptic longitude 36.2°, from the catalogue
  // conversion in public/data/bright-stars.bin), in the scene's frame.
  const real: V3 = [-0.6644, 0.3421, -0.6644];
  return { a: Math.atan2(real[2], real[0]) - Math.atan2(sun[2], sun[0]), sun };
})();
/** The Sun: 13° above the rings, behind the planet in every take. */
export const SUN: V3 = turnY(SKY_TURN.sun, SKY_TURN.a);

/** A camera `dist` radii out, `elev` above the rings (negative: under), `az` round the pole. */
const posOf = (az: number, elev: number, dist: number): V3 =>
  turnY([0, dist * Math.sin(elev), dist * Math.cos(elev)], az);

// ---------- screens ----------

/** Upright screens (phones) have their own framing, the same test as the layout's. */
export const PORTRAIT = 0.8;
export const isPortrait = (aspect: number): boolean => aspect < PORTRAIT;

/** A point of the design screen (CSS px) in screen units, centers scaled by width and height. */
export const toScreen = (aspect: number, X: number, Y: number): { x: number; y: number } => {
  const [W, H] = isPortrait(aspect) ? [390, 844] : [1440, 900];
  return { x: (X / W - 0.5) * aspect, y: 0.5 - Y / H };
};
/**
 * How a size on the design screen scales, as a fraction of the height. Wide: by the smaller of
 * the width and the picture between the cinema bars (602 px of 900 at 1440 wide). Upright: by
 * the smaller of the width and the height.
 */
export const sizeScale = (aspect: number): number =>
  isPortrait(aspect)
    ? Math.min(aspect / 390, 1 / 844)
    : Math.min(aspect / 1440, Math.min(1, aspect / 2.39) / 602);

// ---------- shot one, 06: the planet against the light ----------

/** A keyframe of shot one: the planet's center and equatorial radius on the design screen. */
interface PlanetKey {
  X: number;
  Y: number;
  R: number;
  dist: number;
}
/** 0, the first stop (the crescent up from the first paint); 0.04 opened up; 0.099 whole. */
const SHOT1_P = [0, 0.04, 0.099] as const;
const SHOT1_WIDE: readonly PlanetKey[] = [
  { X: 1040, Y: 450, R: 229, dist: 6.7863 },
  { X: 1020, Y: 450, R: 250, dist: 6.7 },
  { X: 760, Y: 450, R: 279, dist: 6.45373 },
];
const SHOT1_TALL: readonly PlanetKey[] = [
  { X: 195, Y: 260, R: 130, dist: 6.7863 },
  { X: 195, Y: 260, R: 144, dist: 6.7 },
  { X: 195, Y: 270, R: 158, dist: 6.45373 },
];
/** The camera's height angle to start from: a little under the rings, as in the film. */
const ELEV = -0.116;
/** The Sun just past the limb at ten o'clock: (-0.87, -0.5) of the radius from the center. */
const SUN_AT = (150 * Math.PI) / 180;
const SUN_OUT = 1.003;

/** The limb of the planet (radius 1) seen from pos: its horizontal half width on screen. */
const limbHalfWidth = (c: Pose): number => {
  const d = Math.hypot(...c.pos);
  const center = scale(c.pos, 1 / (d * d));
  const rad = Math.sqrt(Math.max(0, 1 - 1 / (d * d)));
  const n = norm(c.pos);
  const a = norm(cross(n, [0, 1, 0]));
  const b = cross(n, a);
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const pt = add(center, add(scale(a, rad * Math.cos(t)), scale(b, rad * FLAT * Math.sin(t))));
    const s = project(c, sub(pt, c.pos));
    lo = Math.min(lo, s.x);
    hi = Math.max(hi, s.x);
  }
  return (hi - lo) / 2;
};

/** Least squares by damped Gauss-Newton with a numeric Jacobian: small problems only. */
const solve = (f: (x: number[]) => number[], x0: number[], iterations = 40): number[] => {
  let x = [...x0];
  let lambda = 1e-3;
  const cost = (r: number[]): number => r.reduce((s, v) => s + v * v, 0);
  let r = f(x);
  for (let it = 0; it < iterations && cost(r) > 1e-14; it++) {
    const n = x.length;
    const J = x.map((_, j) => {
      const h = 1e-6;
      const xp = [...x];
      xp[j] = (xp[j] ?? 0) + h;
      return f(xp).map((v, i) => (v - (r[i] ?? 0)) / h);
    });
    // Normal equations: (JᵀJ + λ diag) dx = -Jᵀr
    const A = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) =>
        (J[i] ?? []).reduce((s, v, k) => s + v * (J[j]?.[k] ?? 0), 0),
      ),
    );
    const g = Array.from({ length: n }, (_, i) =>
      (J[i] ?? []).reduce((s, v, k) => s + v * (r[k] ?? 0), 0),
    );
    for (let tries = 0; tries < 8; tries++) {
      const M = A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lambda) + 1e-12 : v)));
      const dx = gauss(
        M,
        g.map((v) => -v),
      );
      const xn = x.map((v, i) => v + (dx[i] ?? 0));
      const rn = f(xn);
      if (cost(rn) < cost(r)) {
        x = xn;
        r = rn;
        lambda = Math.max(1e-7, lambda / 4);
        break;
      }
      lambda *= 8;
    }
  }
  return x;
};
const gauss = (M: number[][], b: number[]): number[] => {
  const n = b.length;
  const a = M.map((row, i) => [...row, b[i] ?? 0]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]?.[c] ?? 0) > Math.abs(a[p]?.[c] ?? 0)) p = r;
    [a[c], a[p]] = [a[p] ?? [], a[c] ?? []];
    const piv = a[c]?.[c] ?? 1;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = (a[r]?.[c] ?? 0) / piv;
      for (let j = c; j <= n; j++) (a[r] as number[])[j] = (a[r]?.[j] ?? 0) - k * (a[c]?.[j] ?? 0);
    }
  }
  return a.map((row, i) => (row[n] ?? 0) / (row[i] || 1));
};

/**
 * Shot one's camera for a key: the planet's center and radius where the plan puts them, the Sun
 * tangent to the limb at ten o'clock. The Sun keeps its place among the stars: the camera moves
 * round the planet (and a little up or down) until it sees the Sun there, and turns to frame.
 */
const fitShot1 = (aspect: number, k: PlanetKey): Pose => {
  const c = toScreen(aspect, k.X, k.Y);
  const rho = k.R * sizeScale(aspect);
  const sunX = c.x + SUN_OUT * rho * Math.cos(SUN_AT);
  const sunY = c.y + SUN_OUT * rho * Math.sin(SUN_AT);
  const pose = (x: number[]): Pose => ({
    pos: posOf(x[0] ?? 0, x[1] ?? ELEV, k.dist),
    yaw: x[2] ?? 0,
    pitch: x[3] ?? 0,
    roll: x[4] ?? 0,
    fov: x[5] ?? 1,
  });
  const residual = (x: number[]): number[] => {
    const cam = pose(x);
    const pl = project(cam, norm(scale(cam.pos, -1)));
    const sn = project(cam, SUN);
    return [
      pl.x - c.x,
      pl.y - c.y,
      sn.x - sunX,
      sn.y - sunY,
      limbHalfWidth(cam) - rho,
      0.05 * ((x[1] ?? ELEV) - ELEV),
    ];
  };
  // Round the pole, the place that sees the Sun at the planet's edge, nearest the film's.
  const want = Math.atan(SUN_OUT * Math.tan(Math.asin(1 / k.dist)));
  let best = SKY_TURN.a;
  let err = Infinity;
  for (let i = 0; i < 720; i++) {
    const az = SKY_TURN.a + ((i - 360) / 360) * Math.PI;
    const sep = Math.acos(clamp(dot(SUN, norm(scale(posOf(az, ELEV, k.dist), -1))), -1, 1));
    const e = Math.abs(sep - want) + 0.01 * Math.abs(az - SKY_TURN.a);
    if (e < err) {
      err = e;
      best = az;
    }
  }
  const fw = norm(scale(posOf(best, ELEV, k.dist), -1));
  const x0 = [best, ELEV, yawOf(fw), pitchOf(fw), 0, Math.tan(Math.asin(1 / k.dist)) / rho];
  return pose(solve(residual, x0));
};

const shot1Cache = new Map<number, Pose[]>();
/** Shot one's keys for a screen, fitted once per shape. */
const shot1Keys = (aspect: number): Pose[] => {
  const key = Math.round(aspect * 1000);
  const hit = shot1Cache.get(key);
  if (hit) return hit;
  const keys = isPortrait(aspect) ? SHOT1_TALL : SHOT1_WIDE;
  const out = keys.map((k) => fitShot1(aspect, k));
  // Keep the yaw from wrapping between keys.
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1] as Pose;
    const b = out[i] as Pose;
    b.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
  }
  shot1Cache.set(key, out);
  return out;
};

/** In between two poses, each part eased the same. */
const between = (a: Pose, b: Pose, t: number): Pose => ({
  pos: lerp3(a.pos, b.pos, t),
  yaw: mix(a.yaw, b.yaw, t),
  pitch: mix(a.pitch, b.pitch, t),
  roll: mix(a.roll, b.roll, t),
  fov: mix(a.fov, b.fov, t),
});

const ease = (t: number): number => t * t * (3 - 2 * t);
const mixLog = (a: number, b: number, t: number): number => a * Math.pow(b / a, t);
/** Cubic Hermite from a to b over t in 0..1, with slopes da and db per unit of t. */
const hermite = (a: number, b: number, da: number, db: number, t: number): number => {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * da + (-2 * t3 + 3 * t2) * b + (t3 - t2) * db
  );
};

/** Shot one at p, up to the whole planet (0.099): open up, hold, then the pan with no words. */
const shot1At = (p: number, aspect: number): Pose => {
  const [k0, k1, k2] = shot1Keys(aspect) as [Pose, Pose, Pose];
  if (p <= SHOT1_P[1]) return between(k0, k1, ease(clamp(p / SHOT1_P[1], 0, 1)));
  return between(k1, k2, ease(clamp((p - PAN_FROM) / (SHOT1_P[2] - PAN_FROM), 0, 1)));
};

// ---------- 06 to 07: the ring covers the lens, the camera cuts on its movement ----------

/** The pan ends here; the whole planet holds until APPROACH_FROM. */
const PAN_FROM = 0.042;
const APPROACH_FROM = 0.102;
/**
 * The cut. Both cameras share their aim, roll and lens on either side of it, so every star stays
 * where it was; only the place they stand changes, along the line from a point of the Cassini
 * Division, so the division is the same line in both frames. The ring's band runs edge to edge
 * by then, over more than half the picture between the bars.
 */
export const CUT_AT = 0.132;
/**
 * Around the cut the camera tilts down at one rate, the same on both sides: the division climbs
 * the middle of the picture at 9.17 heights per unit of progress, through 0.60 of the height at
 * 0.120, 0.49 at the cut and 0.38 at 0.144 (y down). A camera that turns, and does not move,
 * moves every line the same way: the cut lands in the middle of one movement.
 */
const CLIMB = 9.17;
/** The close take's stop, then the flight round to the view from under the rings (07). */
export const CLOSE_AT = 0.1655;
export const UNDER_FROM = 0.193;
export const UNDER_AT = 0.2255;

/** One form's takes after the cut, fitted to the plan's marks (see the tests). */
interface Takes {
  /** Shot one at the cut: a long lens on the near edge of the rings. */
  cut: Pose;
  /** The close take at the cut: nearer the same point of the division, the same aim. */
  near: V3;
  /** Its stop: the band thinner and higher, its lower edge over the ship's column. */
  close: Pose;
  /**
   * 07: from well under the ring plane, the planet's dark belly huge over the far side of the
   * rings, its lower limb cut out against them, the ship in the dark below.
   */
  under: Pose;
}
/**
 * Fitted on 1440 x 900: at the cut the division runs through the middle at 0.49 of the height,
 * rising 12° to the right, and the band from the A ring's outer edge to the B ring's inner one
 * covers 0.45 of the height; a corner of sky stays at the top left, past the lit limb. At the
 * close stop the B ring's inner edge crosses the ship's column at 0.55 of the height. Under the
 * rings (07, keyframe 07-under-rings-desktop-alt): the camera 40° under the ring plane, so the
 * near side of the rings is out of the picture above and the far side runs behind the planet.
 * The dark curve of the belly comes down, meets the band and goes back up on the other side.
 * The planet's lower limb sits at (0.48 W, 0.45 H), a little higher than the plan's 0.55 so the
 * band stays clear of the ship; the ring's outer edge crosses the ship's column at 570 of 900,
 * rising 12° to the right. Round the pole it stands where the Sun, about 35° off, lights a thin
 * crescent low on the limb.
 */
const WIDE: Takes = {
  cut: {
    pos: [1.8796, -0.24351, 2.80318],
    yaw: -0.76652,
    pitch: 0.16115,
    roll: -0.15712,
    fov: 0.19383,
  },
  near: [1.36644, -0.12175, 2.26994],
  close: {
    pos: [1.36644, -0.12175, 2.26994],
    yaw: -0.76652,
    pitch: 0.11674,
    roll: -0.05046,
    fov: 0.38766,
  },
  under: {
    pos: [1.36808, -3.40318, 3.75877],
    yaw: -0.41642,
    pitch: 0.52163,
    roll: -0.27463,
    fov: 0.25193,
  },
};
/**
 * Fitted on 390 x 844, the same way: band 0.55 of the height at the cut (a phone has no bars, and
 * a wider band hides more of the cut), the close take 0.6 of the way to the division, the B
 * ring's edge at 0.47 of the height in the ship's column at the close stop; under the rings, the
 * lower limb at (0.47 W, 0.42 H), the ring's outer edge at 455 of 844 in the ship's column.
 */
const TALL: Takes = {
  cut: {
    pos: [1.63599, -0.23603, 2.84952],
    yaw: -0.83942,
    pitch: 0.15628,
    roll: -0.11102,
    fov: 0.17372,
  },
  near: [1.19508, -0.14162, 2.45369],
  close: {
    pos: [1.19508, -0.14162, 2.45369],
    yaw: -0.83942,
    pitch: 0.09663,
    roll: -0.16697,
    fov: 0.3127,
  },
  under: {
    pos: [1.36808, -3.78081, 3.75877],
    yaw: -0.43203,
    pitch: 0.56645,
    roll: -0.29635,
    fov: 0.37491,
  },
};
/** 07 opens on the same view a little further back round the planet, then holds still. */
const UNDER_TURN = -0.08;
const underStart = (u: Pose): Pose => ({
  ...u,
  pos: turnY(u.pos, UNDER_TURN),
  yaw: u.yaw + UNDER_TURN,
  fov: u.fov * 1.06,
});
export const takesFor = (aspect: number): Takes => (isPortrait(aspect) ? TALL : WIDE);

/** Along the orbit from one place to another: radius, height and the angle round, never a chord. */
const orbitBetween = (a: V3, b: V3, t: number): V3 => {
  const ra = Math.hypot(a[0], a[2]);
  const rb = Math.hypot(b[0], b[2]);
  const aa = Math.atan2(a[2], a[0]);
  let ab = Math.atan2(b[2], b[0]);
  ab = aa + Math.atan2(Math.sin(ab - aa), Math.cos(ab - aa));
  const r = mix(ra, rb, t);
  const az = mix(aa, ab, t);
  return [r * Math.cos(az), mix(a[1], b[1], t), r * Math.sin(az)];
};
const unwrap = (from: number, to: number): number =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Which take is on: 1 the planet against the light, 2 the close take, 3 under the rings. */
export const shotAt = (p: number): 1 | 2 | 3 => (p < CUT_AT ? 1 : p < CLOSE_AT ? 2 : 3);

/**
 * The camera from the first stop to the end of the view from under the rings (UNDER_AT, held
 * to the way out). Pure: the same progress gives the same frame, whichever way the visitor
 * scrolls and however fast.
 */
export const saturnPose = (p: number, aspect: number): Pose => {
  if (p <= SHOT1_P[2]) return shot1At(p, aspect);
  const k = shot1Keys(aspect)[2] as Pose;
  const t = takesFor(aspect);
  if (p < APPROACH_FROM) return k;
  if (p < CUT_AT) {
    // In close on the near edge of the rings: a dolly and a zoom to a long lens, eased in, and
    // the tilt down already under way when the cut comes.
    const span = CUT_AT - APPROACH_FROM;
    const u = (p - APPROACH_FROM) / span;
    const w = ease(u);
    const tilt = -CLIMB * t.cut.fov * span;
    return {
      pos: lerp3(k.pos, t.cut.pos, hermite(0, 1, 0, 0, u)),
      yaw: mix(k.yaw, unwrap(k.yaw, t.cut.yaw), w),
      pitch: hermite(k.pitch, t.cut.pitch, 0, tilt, u),
      roll: mix(k.roll, t.cut.roll, w),
      fov: mixLog(k.fov, t.cut.fov, w),
    };
  }
  if (p < CLOSE_AT) {
    // The close take: the same aim at the cut, the tilt carrying on, then the band thins as the
    // lens widens and the camera settles on its stop.
    const span = CLOSE_AT - CUT_AT;
    const u = (p - CUT_AT) / span;
    const w = ease(u);
    const tilt = -CLIMB * t.cut.fov * span;
    return {
      pos: t.near,
      yaw: mix(t.cut.yaw, t.close.yaw, w),
      pitch: hermite(t.cut.pitch, t.close.pitch, tilt, 0, u),
      roll: mix(t.cut.roll, t.close.roll, w),
      fov: mixLog(t.cut.fov, t.close.fov, w),
    };
  }
  const us = underStart(t.under);
  if (p < UNDER_FROM) {
    // Round the planet, out past the rings' edge, to the view from under them (07).
    const w = ease((p - CLOSE_AT) / (UNDER_FROM - CLOSE_AT));
    return {
      pos: orbitBetween(t.close.pos, us.pos, w),
      yaw: mix(t.close.yaw, unwrap(t.close.yaw, us.yaw), w),
      pitch: mix(t.close.pitch, us.pitch, w),
      roll: mix(t.close.roll, us.roll, w),
      fov: mixLog(t.close.fov, us.fov, w),
    };
  }
  const w = ease(clamp((p - UNDER_FROM) / (UNDER_AT - UNDER_FROM), 0, 1));
  return {
    pos: orbitBetween(us.pos, t.under.pos, w),
    yaw: mix(us.yaw, unwrap(us.yaw, t.under.yaw), w),
    pitch: mix(us.pitch, t.under.pitch, w),
    roll: mix(us.roll, t.under.roll, w),
    fov: mix(us.fov, t.under.fov, w),
  };
};

/**
 * Exposure for the planet and for the rings, and the light model (uSExp). Under the rings the
 * planet's exposure falls to half, so its crescent stays a rim and the belly reads dark. The rings glow
 * brighter from close by, the gain rising over the ring's movement through the cut (0.120 to
 * 0.144), never on the cut itself. The light stays the backlit one (z 0) all through: the
 * planet is a dark globe with a lit rim, and the film's lit close-up model would show its day
 * side from under the rings.
 */
export const saturnGain = (p: number): [number, number, number] => {
  const close = smooth(0.12, 0.144, p);
  const under = smooth(CLOSE_AT, UNDER_FROM, p);
  return [mix(1, 0.5, under), mix(mix(1, 1.8, close), 1.6, under), 0];
};
/**
 * The stars stay up across the cut: the exposure never drops under this between 0.120 and
 * 0.144 (eased in and out over 0.008), so the same star is there on both sides of it.
 */
export const exposureFloor = (p: number): number =>
  0.18 * smooth(0.112, 0.12, p) * (1 - smooth(0.144, 0.152, p));

// ---------- the ship ----------

/** The ship's marks: progress, then center x, y and the ring's long diameter, in design px. */
const SHIP_P = [0, 0.04, 0.099, 0.1655, 0.2255, 0.25, 0.285, 0.35] as const;
const SHIP_WIDE: readonly (readonly [number, number, number])[] = [
  [745, 348, 30],
  [722, 377, 28],
  [639, 531, 26],
  [573, 562, 24],
  [482, 626, 24],
  [456, 637, 23],
  [427, 644, 22],
  [395, 651, 21],
];
const SHIP_TALL: readonly (readonly [number, number, number])[] = [
  [135, 354, 22],
  [157, 377, 21],
  [215, 403, 20],
  [235, 450, 18],
  [260, 510, 18],
  [247, 536, 18],
  [196, 567, 17],
  [116, 582, 16],
];

/** Monotone cubic (Fritsch-Carlson) through the points: it never overshoots a mark. */
const monotone = (xs: readonly number[], ys: readonly number[], x: number): number => {
  const n = xs.length;
  if (x <= (xs[0] ?? 0)) return ys[0] ?? 0;
  if (x >= (xs[n - 1] ?? 0)) return ys[n - 1] ?? 0;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++)
    d.push(((ys[i + 1] ?? 0) - (ys[i] ?? 0)) / ((xs[i + 1] ?? 0) - (xs[i] ?? 0)));
  // Fritsch-Carlson's harmonic slopes keep each piece between its two marks.
  const m: number[] = [d[0] ?? 0];
  for (let i = 1; i < n - 1; i++) {
    const a = d[i - 1] ?? 0;
    const b = d[i] ?? 0;
    m.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  m.push(d[n - 2] ?? 0);
  let i = 0;
  while (x > (xs[i + 1] ?? 0)) i++;
  const h = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
  return hermite(
    ys[i] ?? 0,
    ys[i + 1] ?? 0,
    (m[i] ?? 0) * h,
    (m[i + 1] ?? 0) * h,
    (x - (xs[i] ?? 0)) / h,
  );
};

/** The ship on screen: center and radius in screen units, its pose for drawShip. */
export interface ShipMark {
  x: number;
  y: number;
  r: number;
  roll: number;
  tilt: number;
  /** The light on its rim: 1 in the Sun, 0.45 in the planet's shadow. */
  lit: number;
}

/** The ship's last mark: after it, the plunge carries it out of the picture (controller.ts). */
const SHIP_END = SHIP_P[SHIP_P.length - 1] ?? 0.35;
/**
 * The span of progress the heading is read over, either way: the path's chord over it, so the
 * bow follows the way the ship goes on screen and turns smoothly where the path bends at a mark.
 */
const HEADING_SPAN = 0.002;

/** Where the ship is on the design screen at progress p (CSS px): center and long diameter. */
const shipMark = (tall: boolean, p: number): [number, number, number] => {
  const marks = tall ? SHIP_TALL : SHIP_WIDE;
  return [0, 1, 2].map((i) =>
    monotone(
      SHIP_P,
      marks.map((m) => m[i] ?? 0),
      p,
    ),
  ) as [number, number, number];
};

/**
 * Where the ship is at progress p on a w x h screen (CSS px), from the plan's marks. The size
 * scales with the form's smaller factor, never under 16 px or over 32 px across. The bow points
 * the way the ship moves on screen, read off its own path (Elias, 14/12/2026): a fixed angle had
 * it flying sideways, and at the end backwards, under the rings.
 */
export const shipAtProgress = (p: number, w: number, h: number): ShipMark => {
  const aspect = w / Math.max(1, h);
  const tall = isPortrait(aspect);
  const [X, Y, D] = shipMark(tall, p);
  const at = toScreen(aspect, X, Y);
  const px = clamp(D * sizeScale(aspect) * h, 16, 32);
  // The heading: the chord of the path round p, on the real screen (x and y scale apart).
  const q = clamp(p, 0, SHIP_END);
  const a = toScreen(
    aspect,
    ...(shipMark(tall, Math.max(0, q - HEADING_SPAN)).slice(0, 2) as [number, number]),
  );
  const b = toScreen(
    aspect,
    ...(shipMark(tall, Math.min(SHIP_END, q + HEADING_SPAN)).slice(0, 2) as [number, number]),
  );
  // The bow on the screen vector (dx, dy), y down: roll = atan2(dx, -dy).
  const roll = Math.atan2(b.x - a.x, b.y - a.y);
  const k = ease(clamp(p / SHOT1_P[2], 0, 1));
  return {
    x: at.x,
    y: at.y,
    r: px / 2 / h,
    roll,
    tilt: mix(0.86, 0.62, k),
    lit: 1 - 0.55 * smooth(0.178, 0.208, p),
  };
};
